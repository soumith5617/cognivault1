from app.services.ranking import rank

def test_case_evidence():
    data = [
        {"text":"Management renegotiated the XYZ Solutions contract after reviewing the ABC Retail experience, resulting in an actual profit of INR 180000.", "type":"observation"},
        {"text":"Management renegotiated the XYZ Solutions contract after reviewing the ABC Retail experience, resulting in an actual profit of INR 180000. | Involving: XYZ Solutions, Management", "document_id":"xyz"},
        {"text":"The actual profit was Rs. 30000, which was an 80 percent reduction from the expected profit of Rs. 150000. | When: 2026-04-20", "document_id":"abc"},
        {"text":"TechNova Solutions completed a project for client ABC Retail on April 20, 2026. | Involving: TechNova Solutions, ABC Retail", "document_id":"abc"}
    ]
    rows=rank(data,"ABC Retail project profit reduction")
    assert rows[0]["document_id"]=="abc" and "30000" in rows[0]["text"]
    assert len(rows)==3 and len(data)==4
    assert next(x for x in rows if x["document_id"]=="xyz")["copies"]==2
    assert rank(data,"profit reduction","ABC Retail")[0]["document_id"]=="abc"

def test_distinct_sources():
    assert len(rank([{"text":"Same.","document_id":s} for s in ["one","two"]],"same"))==2

def test_distinct_numbers_and_dates():
    rows=[{"text":x,"document_id":"a"} for x in ["Profit 1.5","Profit 15","Profit 15 | When: May","Profit 15 | When: June"]]
    assert len(rank(rows,"profit"))==4

def test_empty_recall():
    assert rank([], "nothing")==[]

def test_no_overlap():
    assert [r["text"] for r in rank([{"text":"one"},{"text":"two"}],"other")]==["one","two"]

def test_references():
    r=rank([{"text":"Price revised.","id":"1"},{"text":"Price revised. | When: today","id":"2","document_id":"d"}],"price")[0]
    assert [ref["id"] for ref in r["references"]]==["1","2"]
