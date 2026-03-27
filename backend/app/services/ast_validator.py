import sqlglot
from sqlglot import parse_one, exp
from sqlglot.errors import ParseError
from sqlglot.errors import ParseError

def validate_sql_logic(student_sql: str, golden_sql: str = None) -> dict:
    """
    Parses the student's SQL query into an AST and checks for logical/syntax errors.
    Returns:
        {
            "is_valid": bool,
            "error_message": str | None,
            "hints": list[str]
        }
    """
    if not student_sql.strip():
         return {
             "is_valid": False,
             "error_message": "Empty query submitted",
             "hints": ["Please write a SQL query before submitting."]
         }
         
    try:
        # Parse into AST, we default to standard/mysql dialect as it covers most beginner cases
        ast = parse_one(student_sql, read="mysql")
        
        hints = []
        is_valid = True
        error_message = None
        
        # --- Logical Checks (Conceptual Execution Order) ---
        
        has_having = bool(list(ast.find_all(exp.Having)))
        has_group_by = bool(list(ast.find_all(exp.Group)))
        has_where = bool(list(ast.find_all(exp.Where)))
        
        # 1. Checking HAVING without GROUP BY
        # HAVING is intended to filter groups, not individual rows.
        if has_having and not has_group_by:
            is_valid = False
            error_message = "Logical Error in Query Design"
            hints.append("มีการใช้คำสั่ง HAVING โดยที่ไม่มีการจัดกลุ่มข้อมูล (GROUP BY) หากต้องการกรองข้อมูลระดับแถวทั่วไป กรุณาเปลี่ยนไปใช้ WHERE แทนครับ")
            
        # 2. Strict Structure Checking against Golden Query
        if golden_sql:
            try:
                golden_ast = parse_one(golden_sql, read="mysql")
                
                # Check for presence of key clauses
                clauses_to_check = [
                    (exp.Join, "JOIN (การเชื่อมตาราง)"),
                    (exp.Group, "GROUP BY (การจัดกลุ่มข้อมูล)"),
                    (exp.Order, "ORDER BY (การเรียงลำดับข้อมูล)"),
                    (exp.Having, "HAVING (การกรองข้อมูลหลังจัดกลุ่ม)"),
                ]
                
                for clause_type, clause_name in clauses_to_check:
                    golden_has = bool(list(golden_ast.find_all(clause_type)))
                    student_has = bool(list(ast.find_all(clause_type)))
                    
                    if golden_has and not student_has:
                        return {
                            "is_valid": False,
                            "error_message": f"Missing {clause_name.split()[0]} clause",
                            "hints": [
                                f"โจทย์ข้อนี้ต้องการให้ใช้คำสั่ง {clause_name} แต่ในคำตอบของคุณยังไม่มีการเรียกใช้ครับ",
                                "กรุณาอ่านโจทย์และปรับโครงสร้างคำสั่ง SQL ให้ตรงตามที่โจทย์ระบุ"
                            ]
                        }
                    elif not golden_has and student_has:
                        return {
                            "is_valid": False,
                            "error_message": f"Unexpected {clause_name.split()[0]} clause",
                            "hints": [
                                f"คำตอบของคุณมีการใช้คำสั่ง {clause_name} ซึ่งคำสั่งนี้ไม่จำเป็นสำหรับโจทย์ข้อนี้ครับ",
                                "ลองพิจารณาวิธีการเขียนใหม่ให้เรียบง่ายขึ้นโดยไม่ต้องใช้คำสั่งดังกล่าว"
                            ]
                        }
            except ParseError:
                pass # If golden query is malformed, we just skip strict check
        
        return {
            "is_valid": is_valid,
            "error_message": error_message,
            "hints": hints
        }
        
    except ParseError as e:
        # Get the first parse error Description
        error_desc = e.errors[0]["description"] if e.errors else str(e)
        return {
            "is_valid": False,
            "error_message": "SQL Syntax Error",
            "hints": [
                "ระบบพบข้อผิดพลาดทางไวยากรณ์ (Syntax Error) ในคำสั่งของคุณ",
                f"จุดที่น่าจะผิด: {error_desc}",
                "โปรดตรวจสอบการสะกดคำสั่ง, วงเล็บ, หรือเครื่องหมายจุลภาค (,) อีกครั้ง"
            ]
        }
    except Exception as e:
         return {
            "is_valid": False,
            "error_message": "Unexpected parsing error",
            "hints": [f"ระบบไม่สามารถประมวลผลคำสั่งนี้ได้: {str(e)}"]
         }
