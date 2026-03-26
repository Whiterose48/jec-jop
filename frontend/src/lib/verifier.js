/**
 * Deterministic Query Verifier v2
 * 
 * Compares student query results with golden query results.
 * Supports:
 *  - Order-sensitive comparison (when ORDER BY is required)
 *  - Order-independent comparison (set equality)
 *  - Flexible column alias matching (compare data, not just names)
 *  - Constraint checking (DISTINCT, JOIN type, specific keywords)
 *  - Robust NULL, numeric decimal, bigint, and date normalization
 */

import { dbManager } from './db-manager.js';

export class Verifier {
    /**
     * Main verify method.
     * @param {string} studentQuery - The student's SQL query
     * @param {string} goldenQuery - The expected (golden) SQL query
     * @param {object} [problem] - Optional problem metadata with constraints & orderSensitive flag
     * @returns {Promise<object>} Verification result
     */
    async verify(studentQuery, goldenQuery, problem = null) {
        try {
            const normalizedStudent = this.normalizeQuery(studentQuery);
            const normalizedGolden = this.normalizeQuery(goldenQuery);

            // Execute both queries
            let goldenResult, studentResult;
            try {
                goldenResult = await dbManager.executeQuery(normalizedGolden);
            } catch (err) {
                console.error('❌ Golden query execution error:', err);
                return this.errorResult('ระบบไม่สามารถรัน Golden Query ได้: ' + err.message);
            }

            try {
                studentResult = await dbManager.executeQuery(normalizedStudent);
            } catch (err) {
                return {
                    success: false,
                    error: err.message,
                    studentResult: null,
                    goldenResult,
                    comparison: null
                };
            }

            // Determine if order matters
            const orderSensitive = problem?.orderSensitive !== undefined
                ? problem.orderSensitive
                : /ORDER\s+BY/i.test(goldenQuery);

            // Compare results
            const comparison = this.compareResults(studentResult, goldenResult, orderSensitive);

            // Check constraints (if problem provides them)
            const constraintResults = this.checkConstraints(normalizedStudent, problem);
            if (constraintResults.length > 0) {
                comparison.constraintViolations = constraintResults;
                comparison.constraintsPass = false;
            } else {
                comparison.constraintsPass = true;
            }

            // Overall success: data must match AND constraints must pass
            const success = comparison.isMatch && comparison.constraintsPass;

            return {
                success,
                studentResult,
                goldenResult,
                comparison
            };
        } catch (error) {
            console.error('❌ Verification error:', error);
            return this.errorResult(error.message);
        }
    }

    // ─── Query Normalization ─────────────────────────────────

    normalizeQuery(query) {
        return query
            .trim()
            .replace(/;+\s*$/, '')   // Remove trailing semicolons
            .replace(/\s+/g, ' ');   // Normalize whitespace
    }

    // ─── Result Comparison ───────────────────────────────────

    compareResults(studentResult, goldenResult, orderSensitive) {
        const comparison = {
            isMatch: false,
            columnCountMatch: false,
            columnNamesMatch: false,
            rowCountMatch: false,
            dataMatch: false,
            orderMatch: true,
            details: {}
        };

        const studentCols = studentResult.columns || [];
        const goldenCols = goldenResult.columns || [];

        // Column count
        comparison.columnCountMatch = studentCols.length === goldenCols.length;
        comparison.details.studentColumnCount = studentCols.length;
        comparison.details.goldenColumnCount = goldenCols.length;
        comparison.details.studentColumns = studentCols;
        comparison.details.goldenColumns = goldenCols;

        // Column name matching (case-insensitive, sorted)
        const sortedStudentCols = [...studentCols].map(c => c.toLowerCase()).sort();
        const sortedGoldenCols = [...goldenCols].map(c => c.toLowerCase()).sort();
        comparison.columnNamesMatch =
            JSON.stringify(sortedStudentCols) === JSON.stringify(sortedGoldenCols);

        // Row count
        comparison.rowCountMatch =
            studentResult.rows.length === goldenResult.rows.length;
        comparison.details.studentRowCount = studentResult.rows.length;
        comparison.details.goldenRowCount = goldenResult.rows.length;

        // If column count doesn't match, try data-level comparison anyway
        // (student might use different aliases but correct data)
        if (comparison.columnCountMatch && comparison.rowCountMatch) {
            if (comparison.columnNamesMatch) {
                // Columns match — compare data directly
                comparison.dataMatch = this.compareData(
                    studentResult, goldenResult, orderSensitive
                );
            } else {
                // Column names differ — try positional comparison (by column index)
                comparison.dataMatch = this.compareDataPositional(
                    studentResult, goldenResult, orderSensitive
                );
                // If data matches positionally, treat column names as acceptable
                if (comparison.dataMatch) {
                    comparison.columnNamesMatch = true;
                }
            }

            // Track order match separately for ORDER BY problems
            if (orderSensitive && comparison.dataMatch) {
                comparison.orderMatch = this.checkOrder(studentResult, goldenResult);
                if (!comparison.orderMatch) {
                    comparison.dataMatch = false;
                }
            }
        } else if (comparison.columnCountMatch && !comparison.rowCountMatch) {
            // Same columns, different row count — still no match, but useful for hints
            comparison.dataMatch = false;
        }

        // Overall data match
        comparison.isMatch =
            comparison.columnCountMatch &&
            comparison.rowCountMatch &&
            comparison.dataMatch;

        return comparison;
    }

    // ─── Data Comparison (by column name) ────────────────────

    compareData(studentResult, goldenResult, orderSensitive) {
        if (studentResult.rows.length === 0 && goldenResult.rows.length === 0) {
            return true;
        }
        if (studentResult.rows.length !== goldenResult.rows.length) {
            return false;
        }

        try {
            const normalizedStudent = studentResult.rows.map(r => this.normalizeRow(r));
            const normalizedGolden = goldenResult.rows.map(r => this.normalizeRow(r));

            if (orderSensitive) {
                // Compare row-by-row in exact order
                return this.rowsMatchOrdered(normalizedStudent, normalizedGolden);
            } else {
                // Compare as sets (order-independent)
                return this.rowsMatchUnordered(normalizedStudent, normalizedGolden);
            }
        } catch (error) {
            console.error('Data comparison error:', error);
            return false;
        }
    }

    // ─── Data Comparison (by position / column index) ─────────

    compareDataPositional(studentResult, goldenResult, orderSensitive) {
        if (studentResult.rows.length === 0 && goldenResult.rows.length === 0) {
            return true;
        }
        if (studentResult.rows.length !== goldenResult.rows.length) {
            return false;
        }

        try {
            // Build column index mapping:
            // Try to match student columns to golden columns by finding the permutation
            // where data matches best
            const studentCols = studentResult.columns;
            const goldenCols = goldenResult.columns;

            // Strategy 1: Same order (positional match)
            const studentByIndex = studentResult.rows.map(row => {
                const arr = [];
                for (const col of studentCols) {
                    arr.push(this.normalizeValue(row[col]));
                }
                return arr;
            });

            const goldenByIndex = goldenResult.rows.map(row => {
                const arr = [];
                for (const col of goldenCols) {
                    arr.push(this.normalizeValue(row[col]));
                }
                return arr;
            });

            if (orderSensitive) {
                return this.arrayRowsMatchOrdered(studentByIndex, goldenByIndex);
            } else {
                return this.arrayRowsMatchUnordered(studentByIndex, goldenByIndex);
            }
        } catch (error) {
            console.error('Positional comparison error:', error);
            return false;
        }
    }

    // ─── Order Check ─────────────────────────────────────────

    checkOrder(studentResult, goldenResult) {
        // For ORDER BY queries: verify first N rows match in sequence
        const studentRows = studentResult.rows.map(r => this.normalizeRow(r));
        const goldenRows = goldenResult.rows.map(r => this.normalizeRow(r));
        return this.rowsMatchOrdered(studentRows, goldenRows);
    }

    // ─── Row Matching Helpers ────────────────────────────────

    normalizeRow(row) {
        const normalized = {};
        for (const key in row) {
            normalized[key.toLowerCase()] = this.normalizeValue(row[key]);
        }
        return normalized;
    }

    normalizeValue(val) {
        if (val === null || val === undefined) {
            return 'NULL';
        }
        if (typeof val === 'boolean') {
            return val ? '1' : '0';
        }
        if (typeof val === 'bigint') {
            return val.toString();
        }
        if (typeof val === 'number') {
            // Handle integer vs float
            if (Number.isInteger(val)) {
                return val.toString();
            }
            // Round to 6 decimal places to handle floating point
            return parseFloat(val.toFixed(6)).toString();
        }
        if (val instanceof Date) {
            return val.toISOString().split('T')[0]; // YYYY-MM-DD
        }
        // String normalization
        let s = String(val).trim();
        // Normalize date-like strings (e.g., "2018-03-18T00:00:00.000Z" → "2018-03-18")
        if (/^\d{4}-\d{2}-\d{2}(T|\s)\d{2}:\d{2}/.test(s)) {
            s = s.substring(0, 10);
        }
        // Normalize string-encoded numbers (e.g., "123.00" → "123", "45.670" → "45.67")
        if (/^-?\d+(\.\d+)?$/.test(s)) {
            const num = parseFloat(s);
            if (!isNaN(num) && isFinite(num)) {
                if (Number.isInteger(num)) {
                    return num.toString();
                }
                return parseFloat(num.toFixed(6)).toString();
            }
        }
        return s;
    }

    rowToString(normalizedRow) {
        // Create a canonical string from a normalized row for comparison
        const keys = Object.keys(normalizedRow).sort();
        return keys.map(k => `${k}=${normalizedRow[k]}`).join('|');
    }

    arrayRowToString(arr) {
        return arr.join('|');
    }

    rowsMatchOrdered(studentRows, goldenRows) {
        if (studentRows.length !== goldenRows.length) return false;
        for (let i = 0; i < studentRows.length; i++) {
            if (this.rowToString(studentRows[i]) !== this.rowToString(goldenRows[i])) {
                return false;
            }
        }
        return true;
    }

    rowsMatchUnordered(studentRows, goldenRows) {
        if (studentRows.length !== goldenRows.length) return false;
        const sortedStudent = [...studentRows].sort((a, b) =>
            this.rowToString(a).localeCompare(this.rowToString(b))
        );
        const sortedGolden = [...goldenRows].sort((a, b) =>
            this.rowToString(a).localeCompare(this.rowToString(b))
        );
        for (let i = 0; i < sortedStudent.length; i++) {
            if (this.rowToString(sortedStudent[i]) !== this.rowToString(sortedGolden[i])) {
                return false;
            }
        }
        return true;
    }

    arrayRowsMatchOrdered(studentRows, goldenRows) {
        if (studentRows.length !== goldenRows.length) return false;
        for (let i = 0; i < studentRows.length; i++) {
            if (this.arrayRowToString(studentRows[i]) !== this.arrayRowToString(goldenRows[i])) {
                return false;
            }
        }
        return true;
    }

    arrayRowsMatchUnordered(studentRows, goldenRows) {
        if (studentRows.length !== goldenRows.length) return false;
        const sortedStudent = [...studentRows].sort((a, b) =>
            this.arrayRowToString(a).localeCompare(this.arrayRowToString(b))
        );
        const sortedGolden = [...goldenRows].sort((a, b) =>
            this.arrayRowToString(a).localeCompare(this.arrayRowToString(b))
        );
        for (let i = 0; i < sortedStudent.length; i++) {
            if (this.arrayRowToString(sortedStudent[i]) !== this.arrayRowToString(sortedGolden[i])) {
                return false;
            }
        }
        return true;
    }

    // ─── Constraint Checking ─────────────────────────────────

    /**
     * Check that the student query satisfies required constraints.
     * Returns array of violation messages (empty = all pass).
     */
    checkConstraints(studentQuery, problem) {
        if (!problem || !problem.constraints || problem.constraints.length === 0) {
            return [];
        }

        const violations = [];
        const upper = studentQuery.toUpperCase();

        for (const c of problem.constraints) {
            switch (c.type) {
                case 'requireDistinct':
                    if (!/\bDISTINCT\b/i.test(studentQuery)) {
                        violations.push('โจทย์กำหนดให้ใช้ DISTINCT');
                    }
                    break;

                case 'requireOrderBy':
                    if (!/\bORDER\s+BY\b/i.test(studentQuery)) {
                        violations.push('โจทย์กำหนดให้ใช้ ORDER BY');
                    }
                    break;

                case 'requireKeyword': {
                    const kw = c.keyword.toUpperCase();
                    if (!upper.includes(kw)) {
                        violations.push(`โจทย์กำหนดให้ใช้ ${c.keyword}`);
                    }
                    break;
                }

                case 'requireFunction': {
                    const fnPattern = new RegExp(`\\b${c.fn}\\s*\\(`, 'i');
                    if (!fnPattern.test(studentQuery)) {
                        violations.push(`โจทย์กำหนดให้ใช้ฟังก์ชัน ${c.fn}()`);
                    }
                    break;
                }

                case 'requireJoinType': {
                    const joinPattern = new RegExp(`\\b${c.joinType}\\s+JOIN\\b`, 'i');
                    if (!joinPattern.test(studentQuery)) {
                        violations.push(`โจทย์กำหนดให้ใช้ ${c.joinType} JOIN`);
                    }
                    break;
                }

                case 'requireAlias':
                    // Check if student query contains the alias (flexible: single/double/backtick quotes)
                    if (!new RegExp(`(AS\\s+['"\`]?${this.escapeRegex(c.alias)}['"\`]?)`, 'i').test(studentQuery) &&
                        !new RegExp(`\\b${this.escapeRegex(c.alias)}\\b`, 'i').test(studentQuery)) {
                        violations.push(`โจทย์กำหนดให้ตั้งชื่อ alias ว่า '${c.alias}'`);
                    }
                    break;

                default:
                    break;
            }
        }

        return violations;
    }

    escapeRegex(str) {
        return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    // ─── Helpers ─────────────────────────────────────────────

    errorResult(message) {
        return {
            success: false,
            error: message,
            studentResult: null,
            goldenResult: null,
            comparison: null
        };
    }

    /**
     * Extract metadata useful for hint generation.
     */
    extractMetadata(studentQuery, comparison) {
        return {
            hasWhere: /WHERE/i.test(studentQuery),
            hasOrderBy: /ORDER BY/i.test(studentQuery),
            hasGroupBy: /GROUP BY/i.test(studentQuery),
            hasHaving: /HAVING/i.test(studentQuery),
            hasLimit: /LIMIT/i.test(studentQuery),
            hasAggregates: /COUNT|SUM|AVG|MAX|MIN/i.test(studentQuery),
            selectsAllColumns: /SELECT\s+\*/i.test(studentQuery),
            hasJoin: /\bJOIN\b/i.test(studentQuery),
            hasSubquery: /\(\s*SELECT/i.test(studentQuery),
            ...(comparison?.details || {})
        };
    }
}

export const verifier = new Verifier();
