from app.services.csv_import import build_employees_from_google_forms, parse_csv_preview


def test_google_forms_csv_is_normalized() -> None:
    csv_content = """חותמת זמן,שם,שם משפחה,מספר אישי,טלפון,מס' ת.ז,יום ראשון - 8.3.2026,יום שני - 9.3.2026,יום שלישי - 10.3.2026,אילוצים מיוחדים השבוע\n2026/03/22 11:53:58,יהלי,לבנה,9123075,0558858606,214435539,בוקר,חופש,לילה,דתי\n2026/03/22 11:54:17,אסף,גולדברג,8121021,0508111590,314333138,צהריים,בוקר,חופש,אם יש לימודים\n""".encode(
        "utf-8-sig"
    )

    preview = parse_csv_preview(csv_content)

    assert preview.imported_count == 2
    assert len(preview.detected_day_columns) == 3
    assert preview.employees[0].employee_name == "יהלי לבנה"
    assert preview.employees[0].is_religious is True
    assert preview.employees[0].preferred_slots == [(0, "morning"), (2, "night")]
    assert preview.employees[0].blocked_slots == [(1, "morning"), (1, "evening"), (1, "night")]

    built = build_employees_from_google_forms(csv_content)
    assert len(built.employees) == 2
    assert built.employees[1].preferred_shift_types == ["evening", "morning"]
    assert built.employees[1].blocked_slots == [(2, "morning"), (2, "evening"), (2, "night")]


def test_google_forms_csv_cp1255_is_supported() -> None:
    csv_content = """חותמת זמן,שם,שם משפחה,מספר אישי,טלפון,מס' ת.ז,יום ראשון - 8.3.2026,אילוצים מיוחדים השבוע\n2026/03/22 11:53:58,יהלי,לבנה,9123075,0558858606,214435539,בוקר,דתי\n""".encode(
        "cp1255"
    )

    preview = parse_csv_preview(csv_content)

    assert preview.imported_count == 1
    assert preview.employees[0].employee_name == "יהלי לבנה"
    assert preview.employees[0].preferred_slots == [(0, "morning")]
    assert preview.employees[0].is_religious is True


def test_google_forms_csv_with_cr_line_endings_is_supported() -> None:
    csv_content = (
        "חותמת זמן,שם,שם משפחה,מספר אישי,טלפון,מס' ת.ז,יום ראשון - 8.3.2026,אילוצים מיוחדים השבוע\r"
        "2026/03/22 11:53:58,יהלי,לבנה,9123075,0558858606,214435539,בוקר,דתי\r"
    ).encode("utf-8-sig")

    preview = parse_csv_preview(csv_content)

    assert preview.imported_count == 1
    assert preview.employees[0].employee_name == "יהלי לבנה"
    assert preview.employees[0].preferred_slots == [(0, "morning")]


def test_google_forms_csv_with_full_name_only_is_supported() -> None:
    csv_content = """חותמת זמן,שם מלא,מספר אישי,טלפון,יום ראשון - 8.3.2026,אילוצים מיוחדים השבוע
2026/03/22 11:53:58,יהלי לבנה,9123075,0558858606,בוקר,
""".encode("utf-8-sig")

    preview = parse_csv_preview(csv_content)

    assert preview.imported_count == 1
    assert preview.employees[0].employee_name == "יהלי לבנה"
    assert preview.employees[0].first_name == "יהלי"
    assert preview.employees[0].last_name == "לבנה"


def test_google_forms_csv_with_semicolon_delimiter_is_supported() -> None:
    csv_content = """חותמת זמן;שם;שם משפחה;מספר אישי;טלפון;מס' ת.ז;יום ראשון - 8.3.2026;יום שני - 9.3.2026;אילוצים מיוחדים השבוע
2026/03/22 11:53:58;יהלי;לבנה;9123075;0558858606;214435539;בוקר;חופש;דתי
""".encode("utf-8-sig")

    preview = parse_csv_preview(csv_content)

    assert preview.imported_count == 1
    assert preview.employees[0].employee_name == "יהלי לבנה"
    assert len(preview.detected_day_columns) == 2
    assert preview.employees[0].is_religious is True
    assert preview.employees[0].blocked_slots == [(1, "morning"), (1, "evening"), (1, "night")]


def test_google_forms_csv_with_tab_delimiter_is_supported() -> None:
    csv_content = """חותמת זמן	שם	שם משפחה	מספר אישי	טלפון	יום ראשון - 8.3.2026	אילוצים מיוחדים השבוע
2026/03/22 11:53:58	יהלי	לבנה	9123075	0558858606	בוקר	
""".encode("utf-8-sig")

    preview = parse_csv_preview(csv_content)

    assert preview.imported_count == 1
    assert preview.employees[0].employee_name == "יהלי לבנה"
    assert preview.employees[0].preferred_slots == [(0, "morning")]


def test_google_forms_headerless_tab_export_is_supported() -> None:
    csv_content = """3/7/2026 11:53:58	יהלי	ליבנה	9123075	0558858606	214435539	5883538	בוקר	בוקר	בוקר	בוקר	בוקר	בוקר	בוקר	אין
3/7/2026 11:54:17	אסף	גולדברג	8121021	0508111590	313433138	56820902	צהריים	צהריים	צהריים	צהריים	חופש	חופש	צהריים	אין
	גל דבי	רופא												דתי
""".encode("utf-8-sig")

    preview = parse_csv_preview(csv_content)

    assert preview.imported_count == 3
    assert len(preview.detected_day_columns) == 7
    assert preview.employees[0].employee_name == "יהלי ליבנה"
    assert preview.employees[0].preferred_slots == [
        (0, "morning"),
        (1, "morning"),
        (2, "morning"),
        (3, "morning"),
        (4, "morning"),
        (5, "morning"),
        (6, "morning"),
    ]
    assert preview.employees[1].blocked_slots == [(4, "morning"), (4, "evening"), (4, "night"), (5, "morning"), (5, "evening"), (5, "night")]
    assert preview.employees[2].employee_name == "גל דבי רופא"
    assert preview.employees[2].is_religious is True


def test_google_forms_headerless_utf16le_tab_export_is_supported() -> None:
    csv_content = """3/7/2026 11:53:58	יהלי	ליבנה	9123075	0558858606	214435539	5883538	בוקר	בוקר	בוקר	בוקר	בוקר	בוקר	בוקר	אין
3/7/2026 11:54:17	אסף	גולדברג	8121021	0508111590	313433138	56820902	צהריים	צהריים	צהריים	צהריים	חופש	חופש	צהריים	אין
""".encode("utf-16-le")

    preview = parse_csv_preview(csv_content)

    assert preview.imported_count == 2
    assert preview.employees[0].employee_name == "יהלי ליבנה"
    assert preview.employees[1].preferred_slots[0] == (0, "evening")


def test_xlsx_file_is_rejected_with_friendly_message() -> None:
    try:
        parse_csv_preview(b"PK\x03\x04fake-xlsx-content")
    except ValueError as error:
        assert "XLSX" in str(error)
    else:
        raise AssertionError("Expected XLSX uploads to be rejected")