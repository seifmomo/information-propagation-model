"""Build the journal-style Word report from the original report content.

The layout follows the two MDPI papers in ``example form/``: A4 page, a wide
left metadata column on page 1, Palatino body text, numbered sections, figures
with captions, booktabs-style tables, and numbered references.

The original, cover-page version of the report is kept as
``report_cover.docx``.  This script reads that file and writes ``report.docx``,
so it can be run repeatedly without nesting transformations.

Usage:
    python build_report.py
"""

from __future__ import annotations

import copy
import math
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Emu, Pt, RGBColor, Twips

import make_paper_figures

BASE_DIR = Path(__file__).resolve().parent
SOURCE = BASE_DIR / "report_cover.docx"
TARGET = BASE_DIR / "report.docx"
LOGO = BASE_DIR / "assets" / "ecu_logo.png"
PAPER_FIG_DIR = BASE_DIR / "figures" / "paper"

BODY_LEFT = Cm(4.61)
BODY_WIDTH = Cm(13.86)
# Slightly narrower than the text column so two figures plus their captions
# can share a page without leaving half-empty pages.
FIGURE_WIDTH = Cm(11.8)
BODY_RIGHT_TAB = Cm(4.61 + 13.86)
BODY_CENTER_TAB = Cm(4.61 + 13.86 / 2)
FULL_WIDTH = Cm(18.48)

FONT = "Palatino Linotype"
MONO = "Consolas"
TEXT_COLOR = RGBColor(0, 0, 0)
GREY = "7F7F7F"
LIGHT_GREY = "A6A6A6"
ECU_RED = "C00000"


# ---------------------------------------------------------------------------
# Low-level XML helpers
# ---------------------------------------------------------------------------
def _insert_ordered(parent, child, order):
    """Insert *child* into *parent* at the position required by the OOXML schema."""
    tag = child.tag.split("}")[-1]
    idx = order.index(tag) if tag in order else len(order)
    for i, existing in enumerate(list(parent)):
        etag = existing.tag.split("}")[-1]
        eidx = order.index(etag) if etag in order else len(order)
        if eidx > idx:
            parent.insert(i, child)
            return child
    parent.append(child)
    return child


PPR_ORDER = [
    "pStyle", "keepNext", "keepLines", "pageBreakBefore", "framePr", "widowControl",
    "numPr", "suppressLineNumbers", "pBdr", "shd", "tabs", "suppressAutoHyphens",
    "kinsoku", "wordWrap", "overflowPunct", "topLinePunct", "autoSpaceDE",
    "autoSpaceDN", "bidi", "adjustRightInd", "snapToGrid", "spacing", "ind",
    "contextualSpacing", "mirrorIndents", "suppressOverlap", "jc", "textDirection",
    "textAlignment", "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr",
    "sectPr", "pPrChange",
]
RPR_ORDER = [
    "rStyle", "rFonts", "b", "bCs", "i", "iCs", "caps", "smallCaps", "strike",
    "dstrike", "outline", "shadow", "emboss", "imprint", "noProof", "snapToGrid",
    "vanish", "webHidden", "color", "spacing", "w", "kern", "position", "sz",
    "szCs", "highlight", "u", "effect", "bdr", "shd", "fitText", "vertAlign",
    "rtl", "cs", "em", "lang", "eastAsianLayout", "specVanish", "oMath",
]
TBLPR_ORDER = [
    "tblStyle", "tblpPr", "tblOverlap", "bidiVisual", "tblStyleRowBandSize",
    "tblStyleColBandSize", "tblW", "jc", "tblCellSpacing", "tblInd", "tblBorders",
    "shd", "tblLayout", "tblCellMar", "tblLook", "tblCaption", "tblDescription",
]
TCPR_ORDER = [
    "cnfStyle", "tcW", "gridSpan", "hMerge", "vMerge", "tcBorders", "shd",
    "noWrap", "tcMar", "textDirection", "tcFitText", "vAlign", "hideMark",
    "headers", "cellIns", "cellDel", "cellMerge", "tcPrChange",
]
TRPR_ORDER = [
    "cnfStyle", "divId", "gridBefore", "gridAfter", "wBefore", "wAfter",
    "cantSplit", "trHeight", "tblHeader", "tblCellSpacing", "jc", "hidden",
    "ins", "del", "trPrChange",
]


def _set_rfonts(rpr, name: str) -> None:
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        _insert_ordered(rpr, rfonts, RPR_ORDER)
    for attr in ("w:asciiTheme", "w:hAnsiTheme", "w:eastAsiaTheme", "w:cstheme"):
        rfonts.attrib.pop(qn(attr), None)
    for attr in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
        rfonts.set(qn(attr), name)


def _set_style_font(style, name: str, size_pt: float, *, bold=None, italic=None, color=None):
    style.font.name = name
    style.font.size = Pt(size_pt)
    if bold is not None:
        style.font.bold = bold
    if italic is not None:
        style.font.italic = italic
    if color is not None:
        style.font.color.rgb = color
    rpr = style.element.get_or_add_rPr()
    _set_rfonts(rpr, name)
    # Explicit size in both scripts keeps the value stable across Word versions.
    for tag in ("w:sz", "w:szCs"):
        el = rpr.find(qn(tag))
        if el is None:
            el = OxmlElement(tag)
            _insert_ordered(rpr, el, RPR_ORDER)
        el.set(qn("w:val"), str(int(round(size_pt * 2))))


def _set_para(style, *, left=None, right=None, first=None, before=None, after=None,
              line=None, align=None, keep_next=None, keep_lines=None, line_rule=None):
    pf = style.paragraph_format
    if left is not None:
        pf.left_indent = left
    if right is not None:
        pf.right_indent = right
    if first is not None:
        pf.first_line_indent = first
    if before is not None:
        pf.space_before = before
    if after is not None:
        pf.space_after = after
    if line is not None:
        pf.line_spacing = line
    if line_rule is not None:
        pf.line_spacing_rule = line_rule
    if align is not None:
        pf.alignment = align
    if keep_next is not None:
        pf.keep_with_next = keep_next
    if keep_lines is not None:
        pf.keep_together = keep_lines


def _add_style(doc, name: str, *, base="Normal", font=FONT, size=10, bold=False,
               italic=False, color=None):
    styles = doc.styles
    if name in [s.name for s in styles]:
        style = styles[name]
    else:
        style = styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
    if base:
        style.base_style = styles[base]
    _set_style_font(style, font, size, bold=bold, italic=italic, color=color)
    return style


def _bottom_border(paragraph, *, sz=6, color=GREY, space=1):
    ppr = paragraph._p.get_or_add_pPr()
    pbdr = ppr.find(qn("w:pBdr"))
    if pbdr is None:
        pbdr = OxmlElement("w:pBdr")
        _insert_ordered(ppr, pbdr, PPR_ORDER)
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), str(sz))
    bottom.set(qn("w:space"), str(space))
    bottom.set(qn("w:color"), color)
    pbdr.append(bottom)


def _shade_paragraph(paragraph, fill="F2F2F2"):
    ppr = paragraph._p.get_or_add_pPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    _insert_ordered(ppr, shd, PPR_ORDER)


def _outline_paragraph(paragraph, *, sz=4, color=LIGHT_GREY):
    ppr = paragraph._p.get_or_add_pPr()
    pbdr = ppr.find(qn("w:pBdr"))
    if pbdr is None:
        pbdr = OxmlElement("w:pBdr")
        _insert_ordered(ppr, pbdr, PPR_ORDER)
    for edge in ("top", "left", "bottom", "right"):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), str(sz))
        el.set(qn("w:space"), "4")
        el.set(qn("w:color"), color)
        pbdr.append(el)


def _add_field(paragraph, instruction: str, placeholder: str = "1"):
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), instruction)
    run = OxmlElement("w:r")
    rpr = OxmlElement("w:rPr")
    _set_rfonts(rpr, FONT)
    sz = OxmlElement("w:sz")
    sz.set(qn("w:val"), "16")
    rpr.append(sz)
    run.append(rpr)
    t = OxmlElement("w:t")
    t.text = placeholder
    run.append(t)
    fld.append(run)
    paragraph._p.append(fld)


def _clear_paragraph(paragraph):
    for child in list(paragraph._p):
        if child.tag != qn("w:pPr"):
            paragraph._p.remove(child)


def _remove_all_paragraphs(container):
    for p in list(container.paragraphs):
        p._element.getparent().remove(p._element)


def _set_cell_margins(table, top=20, bottom=20, left=60, right=60):
    tbl_pr = table._tbl.tblPr
    mar = OxmlElement("w:tblCellMar")
    for edge, value in (("top", top), ("left", left), ("bottom", bottom), ("right", right)):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:w"), str(value))
        el.set(qn("w:type"), "dxa")
        mar.append(el)
    _insert_ordered(tbl_pr, mar, TBLPR_ORDER)


def _set_table_borders(table):
    tbl_pr = table._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement(f"w:{edge}")
        if edge in ("top", "bottom"):
            el.set(qn("w:val"), "single")
            el.set(qn("w:sz"), "8")
            el.set(qn("w:space"), "0")
            el.set(qn("w:color"), "000000")
        else:
            el.set(qn("w:val"), "nil")
        borders.append(el)
    _insert_ordered(tbl_pr, borders, TBLPR_ORDER)


def _header_row_border(table):
    for cell in table.rows[0].cells:
        tc_pr = cell._tc.get_or_add_tcPr()
        tc_borders = OxmlElement("w:tcBorders")
        bottom = OxmlElement("w:bottom")
        bottom.set(qn("w:val"), "single")
        bottom.set(qn("w:sz"), "4")
        bottom.set(qn("w:space"), "0")
        bottom.set(qn("w:color"), "000000")
        tc_borders.append(bottom)
        _insert_ordered(tc_pr, tc_borders, TCPR_ORDER)


def _set_table_layout(table, widths_twips, indent_twips=2614):
    tbl = table._tbl
    tbl_pr = tbl.tblPr
    # Width
    for el in tbl_pr.findall(qn("w:tblW")):
        tbl_pr.remove(el)
    tbl_w = OxmlElement("w:tblW")
    tbl_w.set(qn("w:type"), "dxa")
    tbl_w.set(qn("w:w"), str(sum(widths_twips)))
    _insert_ordered(tbl_pr, tbl_w, TBLPR_ORDER)
    # Indent from the left margin so the table sits in the body column.
    for el in tbl_pr.findall(qn("w:tblInd")):
        tbl_pr.remove(el)
    tbl_ind = OxmlElement("w:tblInd")
    tbl_ind.set(qn("w:type"), "dxa")
    tbl_ind.set(qn("w:w"), str(indent_twips))
    _insert_ordered(tbl_pr, tbl_ind, TBLPR_ORDER)
    # Fixed layout
    for el in tbl_pr.findall(qn("w:tblLayout")):
        tbl_pr.remove(el)
    layout = OxmlElement("w:tblLayout")
    layout.set(qn("w:type"), "fixed")
    _insert_ordered(tbl_pr, layout, TBLPR_ORDER)
    # Grid
    grid = tbl.find(qn("w:tblGrid"))
    if grid is not None:
        for col in list(grid):
            grid.remove(col)
        for width in widths_twips:
            col = OxmlElement("w:gridCol")
            col.set(qn("w:w"), str(width))
            grid.append(col)
    # Cells
    for row in table.rows:
        for cell, width in zip(row.cells, widths_twips):
            tc_pr = cell._tc.get_or_add_tcPr()
            for el in tc_pr.findall(qn("w:tcW")):
                tc_pr.remove(el)
            tc_w = OxmlElement("w:tcW")
            tc_w.set(qn("w:type"), "dxa")
            tc_w.set(qn("w:w"), str(width))
            _insert_ordered(tc_pr, tc_w, TCPR_ORDER)


def _clean_runs(paragraph):
    """Remove direct font/size/colour overrides, keeping emphasis."""
    for run in paragraph.runs:
        rpr = run._r.find(qn("w:rPr"))
        if rpr is None:
            continue
        for tag in ("w:rFonts", "w:sz", "w:szCs", "w:color", "w:shd",
                    "w:highlight", "w:u", "w:position"):
            for el in rpr.findall(qn(tag)):
                rpr.remove(el)


def _strip_emphasis(run):
    r = run._r if hasattr(run, "_r") else run
    rpr = r.find(qn("w:rPr"))
    if rpr is None:
        return
    for tag in ("w:b", "w:bCs", "w:i", "w:iCs"):
        for el in rpr.findall(qn(tag)):
            rpr.remove(el)


def _prepend_run(paragraph, text: str, *, bold=False, italic=False):
    run = paragraph.add_run(text)
    run.bold = bold
    run.italic = italic
    paragraph._p.remove(run._r)
    ppr = paragraph._p.find(qn("w:pPr"))
    if ppr is not None:
        ppr.addnext(run._r)
    else:
        paragraph._p.insert(0, run._r)
    return run


def _lstrip_first_text(paragraph):
    for run in paragraph.runs:
        if run.text:
            run.text = run.text.lstrip()
            if run.text:
                break


def _insert_citation(paragraph, refs: str):
    runs = [r for r in paragraph._p.findall(qn("w:r")) if r.find(qn("w:t")) is not None]
    if not runs:
        return
    last = runs[-1]
    t = last.find(qn("w:t"))
    text = t.text or ""
    if not text.endswith("."):
        return
    t.text = text[:-1]
    if text[:-1].endswith(" "):
        t.text = text[:-2]
    cit = copy.deepcopy(last)
    _strip_emphasis(cit)
    cit_t = cit.find(qn("w:t"))
    cit_t.text = f" [{refs}]"
    cit_t.set(qn("xml:space"), "preserve")
    period = copy.deepcopy(last)
    per_t = period.find(qn("w:t"))
    per_t.text = "."
    last.addnext(cit)
    cit.addnext(period)


# ---------------------------------------------------------------------------
# Content helpers
# ---------------------------------------------------------------------------
def _copy_content(src_paragraph, dst_paragraph):
    for child in src_paragraph._p.iterchildren():
        if child.tag == qn("w:pPr"):
            continue
        dst_paragraph._p.append(copy.deepcopy(child))
    _clean_runs(dst_paragraph)


def _add_body(doc, src_paragraph, style="MDPI Body", citation=None):
    p = doc.add_paragraph(style=style)
    _copy_content(src_paragraph, p)
    _lstrip_first_text(p)
    if citation:
        _insert_citation(p, citation)
    return p


def _add_heading(doc, src_paragraph, text, level):
    style = "MDPI Heading 1" if level == 1 else "MDPI Heading 2"
    p = doc.add_paragraph(style=style)
    if src_paragraph is not None:
        # Preserve any inline mathematics (used by the R0 heading).
        maths = src_paragraph._p.findall(".//" + qn("m:oMath"))
    else:
        maths = []
    if maths:
        # Rebuild the heading text around the first inline math object.
        prefix, suffix = text
        p.add_run(prefix)
        p._p.append(copy.deepcopy(maths[0]))
        p.add_run(suffix)
    else:
        p.add_run(text)
    return p


def _add_list(doc, src_paragraph, marker):
    p = doc.add_paragraph(style="MDPI List")
    _copy_content(src_paragraph, p)
    _lstrip_first_text(p)
    marker_run = _prepend_run(p, marker + "\t")
    marker_run.font.name = FONT
    return p


def _add_equation(doc, src_paragraph, number):
    p = doc.add_paragraph(style="MDPI Equation")
    p.paragraph_format.line_spacing = 1.0
    p.paragraph_format.tab_stops.add_tab_stop(BODY_CENTER_TAB, WD_TAB_ALIGNMENT.CENTER)
    p.paragraph_format.tab_stops.add_tab_stop(BODY_RIGHT_TAB, WD_TAB_ALIGNMENT.RIGHT)
    p.add_run().add_tab()
    omath_para = src_paragraph._p.find(".//" + qn("m:oMathPara"))
    if omath_para is not None:
        omath = omath_para.find(qn("m:oMath"))
    else:
        omath = src_paragraph._p.find(".//" + qn("m:oMath"))
    if omath is not None:
        omath = copy.deepcopy(omath)
        # The source uses a literal ampersand as an alignment marker inside
        # m:eqArr.  Word's real alignment marker is m:aln, but LibreOffice
        # renders m:aln as "&" in PDF.  All rows of the system start with an
        # equally wide dX/dt fraction, so dropping the marker still leaves the
        # equals signs aligned in both Word and LibreOffice.
        for mr in list(omath.iter(qn("m:r"))):
            t = mr.find(qn("m:t"))
            if t is not None and t.text is not None and t.text.strip() == "&":
                mr.getparent().remove(mr)
        p._p.append(omath)
    p.add_run().add_tab()
    p.add_run(f"({number})")
    return p


def _add_figure(doc, image_path, number, caption, width=FIGURE_WIDTH):
    p = doc.add_paragraph(style="MDPI Figure")
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.line_spacing = 1.0
    p.paragraph_format.keep_with_next = True
    run = p.add_run()
    run.add_picture(str(image_path), width=width)
    cap = doc.add_paragraph(style="MDPI Caption")
    bold = cap.add_run(f"Figure {number}. ")
    bold.bold = True
    cap.add_run(caption)
    return p


def _add_table_caption(doc, number, caption):
    p = doc.add_paragraph(style="MDPI Table Caption")
    bold = p.add_run(f"Table {number}. ")
    bold.bold = True
    p.add_run(caption)
    return p


def _add_table(doc, src_table, widths_twips, aligns):
    tbl = copy.deepcopy(src_table._tbl)
    # Remove the old style and use explicit booktabs-like borders.
    for el in tbl.tblPr.findall(qn("w:tblStyle")):
        tbl.tblPr.remove(el)
    # Drop any old direct table borders/cell margins before adding ours.
    for tag in ("w:tblBorders", "w:tblCellMar", "w:tblW", "w:tblInd", "w:tblLayout"):
        for el in tbl.tblPr.findall(qn(tag)):
            tbl.tblPr.remove(el)

    # Insert at the current end of the body, before the section properties.
    # Appending to the body would place the table after w:sectPr, which is
    # invalid and pushes every table to the very end of the document.
    sect_pr = doc.element.body.find(qn("w:sectPr"))
    if sect_pr is None:
        doc._body._body.append(tbl)
    else:
        sect_pr.addprevious(tbl)
    table = doc.tables[-1]
    table.alignment = WD_TABLE_ALIGNMENT.LEFT
    _set_table_layout(table, widths_twips)
    _set_table_borders(table)
    _set_cell_margins(table)
    _header_row_border(table)

    for row_idx, row in enumerate(table.rows):
        tr_pr = row._tr.get_or_add_trPr()
        # The source table may already carry these properties; remove them so
        # each one appears only once (the schema allows at most one of each).
        for tag in ("w:cantSplit", "w:tblHeader"):
            for el in tr_pr.findall(qn(tag)):
                tr_pr.remove(el)
        cant = OxmlElement("w:cantSplit")
        _insert_ordered(tr_pr, cant, TRPR_ORDER)
        if row_idx == 0:
            header = OxmlElement("w:tblHeader")
            _insert_ordered(tr_pr, header, TRPR_ORDER)
        for col_idx, cell in enumerate(row.cells):
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            for p in cell.paragraphs:
                p.style = doc.styles["MDPI Table"]
                p.paragraph_format.left_indent = Cm(0)
                p.paragraph_format.first_line_indent = Cm(0)
                p.paragraph_format.space_before = Pt(0)
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.0
                # Keep all rows of a short table on the same page instead of
                # leaving a two-row fragment behind at the bottom of a page.
                p.paragraph_format.keep_with_next = row_idx < len(table.rows) - 1
                p.alignment = aligns[col_idx] if row_idx else WD_ALIGN_PARAGRAPH.CENTER
                _clean_runs(p)
                if row_idx == 0:
                    for run in p.runs:
                        run.bold = True
    return table


def _add_code(doc, src_paragraph=None, lines=None):
    p = doc.add_paragraph(style="MDPI Code")
    _shade_paragraph(p)
    _outline_paragraph(p)
    if src_paragraph is not None:
        _copy_content(src_paragraph, p)
        for run in p.runs:
            run.font.name = MONO
            run.font.size = Pt(8)
        for t in p._p.findall(".//" + qn("w:t")):
            t.set(qn("xml:space"), "preserve")
    else:
        for i, line in enumerate(lines or []):
            run = p.add_run(line)
            run.font.name = MONO
            run.font.size = Pt(8)
            if i < len(lines) - 1:
                run.add_break()
    return p


def _add_back_paragraph(doc, label, text, first=False):
    p = doc.add_paragraph(style="MDPI Back")
    if first:
        p.paragraph_format.space_before = Pt(10)
    run = p.add_run(f"{label}: ")
    run.bold = True
    p.add_run(text)
    return p


def _add_reference(doc, number, parts):
    p = doc.add_paragraph(style="MDPI Reference")
    p.add_run(f"[{number}] ")
    for text, kind in parts:
        run = p.add_run(text)
        if "i" in kind:
            run.italic = True
        if "b" in kind:
            run.bold = True
    return p


def _add_rule(doc):
    p = doc.add_paragraph(style="MDPI Rule")
    _bottom_border(p, sz=4, color=LIGHT_GREY, space=0)
    return p


# ---------------------------------------------------------------------------
# Header, footer, sidebar
# ---------------------------------------------------------------------------
def _build_first_page_header(section):
    header = section.first_page_header
    _remove_all_paragraphs(header)

    table = header.add_table(rows=1, cols=2, width=FULL_WIDTH)
    table.autofit = False
    table.alignment = WD_TABLE_ALIGNMENT.LEFT
    # No borders.
    tbl_pr = table._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "nil")
        borders.append(el)
    _insert_ordered(tbl_pr, borders, TBLPR_ORDER)
    _set_cell_margins(table, 0, 0, 0, 0)
    widths = [int(Cm(10.5).twips), int(Cm(7.98).twips)]
    _set_table_layout(table, widths, indent_twips=0)

    left_cell, right_cell = table.rows[0].cells
    left_p = left_cell.paragraphs[0]
    left_p.paragraph_format.space_before = Pt(0)
    left_p.paragraph_format.space_after = Pt(0)
    # Normal style uses exact 12.6 pt spacing; that clips inline images and
    # the 19 pt masthead. Header lines must size to their content.
    left_p.paragraph_format.line_spacing = 1.0
    left_p.add_run().add_picture(str(LOGO), height=Cm(1.3))

    right_p = right_cell.paragraphs[0]
    right_p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    right_p.paragraph_format.space_before = Pt(0)
    right_p.paragraph_format.space_after = Pt(0)
    right_p.paragraph_format.line_spacing = 1.0
    run = right_p.add_run("Math 3")
    run.font.name = FONT
    run.font.size = Pt(19)
    run.font.bold = True
    run.font.italic = True
    run.font.color.rgb = RGBColor(0x59, 0x59, 0x59)

    rule = header.add_paragraph()
    rule.paragraph_format.space_before = Pt(4)
    rule.paragraph_format.space_after = Pt(0)
    rule.paragraph_format.line_spacing = Pt(1)
    _bottom_border(rule, sz=6, color=GREY, space=0)


def _build_default_header(section):
    header = section.header
    _remove_all_paragraphs(header)
    p = header.add_paragraph()
    p.paragraph_format.tab_stops.add_tab_stop(FULL_WIDTH, WD_TAB_ALIGNMENT.RIGHT)
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(2)
    left = p.add_run("Math 3 Course Project 2026")
    left.italic = True
    left.font.name = FONT
    left.font.size = Pt(8)
    p.add_run().add_tab()
    _add_field(p, " PAGE ", "2")
    r = p.add_run(" of ")
    r.font.name = FONT
    r.font.size = Pt(8)
    _add_field(p, " NUMPAGES ", "8")
    _bottom_border(p, sz=4, color=GREY, space=1)


def _build_first_page_footer(section):
    footer = section.first_page_footer
    _remove_all_paragraphs(footer)
    p = footer.add_paragraph()
    p.paragraph_format.tab_stops.add_tab_stop(FULL_WIDTH, WD_TAB_ALIGNMENT.RIGHT)
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    left = p.add_run("Math 3 Course Project 2026, Egyptian Chinese University, Cairo, Egypt.")
    left.italic = True
    left.font.name = FONT
    left.font.size = Pt(8)
    p.add_run().add_tab()
    right = p.add_run("Submitted 26 November 2026")
    right.font.name = FONT
    right.font.size = Pt(8)


def _build_default_footer(section):
    footer = section.footer
    _remove_all_paragraphs(footer)
    footer.add_paragraph()


def _sidebar_paragraph(text, *, size=7, bold=False, italic=False, color=None,
                       after=3, border=False, spacing=None):
    rpr = (
        f'<w:rPr><w:rFonts w:ascii="{FONT}" w:hAnsi="{FONT}" w:eastAsia="{FONT}" w:cs="{FONT}"/>'
        f'{"<w:b/>" if bold else ""}{"<w:i/>" if italic else ""}'
        f'{f"<w:color w:val=\"{color}\"/>" if color else ""}'
        f'{f"<w:spacing w:val=\"{spacing}\"/>" if spacing else ""}'
        f'<w:sz w:val="{int(size * 2)}"/><w:szCs w:val="{int(size * 2)}"/>'
        f'</w:rPr>'
    )
    ppr = (
        f'<w:pPr>'
        f'{"<w:pBdr><w:bottom w:val=\"single\" w:sz=\"12\" w:space=\"3\" w:color=\"C00000\"/></w:pBdr>" if border else ""}'
        f'<w:spacing w:before="0" w:after="{int(after * 20)}" '
        f'w:line="{int((size + 1.4) * 20)}" w:lineRule="exact"/>'
        f'<w:jc w:val="left"/>{rpr}'
        f'</w:pPr>'
    )
    text = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    return f'<w:p>{ppr}<w:r>{rpr}<w:t xml:space="preserve">{text}</w:t></w:r></w:p>'


def _add_sidebar(anchor_paragraph):
    paras = [
        _sidebar_paragraph("ECU", size=9, bold=True, color=ECU_RED, after=4, border=True, spacing=20),
        _sidebar_paragraph("Math 3 — Course Project", size=7.5, bold=True, after=5),
        _sidebar_paragraph(
            "Citation: Mohamed, S.E.; Sameh, J. Modeling Information Propagation with a "
            "SIR-Type Model. Math 3 Course Project, Egyptian Chinese University, Cairo, "
            "Egypt, 2026.",
            size=7, after=5,
        ),
        _sidebar_paragraph("Instructor: Dr. Marwa", size=7, after=3),
        _sidebar_paragraph("Submitted: 26 November 2026", size=7, after=5),
        _sidebar_paragraph(
            "Group members: Seif Eldin Mohamed (692501076); Jana Sameh (692501200).",
            size=7, after=5,
        ),
        _sidebar_paragraph(
            "Copyright: © 2026 by the authors. Submitted for academic assessment at the "
            "Egyptian Chinese University. This work is not a peer-reviewed publication.",
            size=7, after=0,
        ),
    ]
    inner = "".join(paras)
    xml = f'''<w:drawing {nsdecls("w", "wp", "a", "r", "m")} xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">
  <wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0"
             relativeHeight="251658240" behindDoc="0" locked="0"
             layoutInCell="1" allowOverlap="1">
    <wp:simplePos x="0" y="0"/>
    <wp:positionH relativeFrom="page"><wp:posOffset>453600</wp:posOffset></wp:positionH>
    <wp:positionV relativeFrom="page"><wp:posOffset>5760000</wp:posOffset></wp:positionV>
    <wp:extent cx="1566000" cy="3960000"/>
    <wp:effectExtent l="0" t="0" r="0" b="0"/>
    <wp:wrapNone/>
    <wp:docPr id="100" name="CourseSidebar" descr="Course metadata sidebar"/>
    <wp:cNvGraphicFramePr/>
    <a:graphic>
      <a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">
        <wps:wsp>
          <wps:cNvSpPr txBox="1"/>
          <wps:spPr>
            <a:xfrm><a:off x="0" y="0"/><a:ext cx="1566000" cy="3960000"/></a:xfrm>
            <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
            <a:noFill/>
            <a:ln><a:noFill/></a:ln>
          </wps:spPr>
          <wps:txbx><w:txbxContent>{inner}</w:txbxContent></wps:txbx>
          <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="0" tIns="0"
                      rIns="0" bIns="0" anchor="t" anchorCtr="0">
            <a:spAutoFit/>
          </wps:bodyPr>
        </wps:wsp>
      </a:graphicData>
    </a:graphic>
  </wp:anchor>
</w:drawing>'''
    drawing = parse_xml(xml)
    run = anchor_paragraph.add_run()
    run._r.append(drawing)


# ---------------------------------------------------------------------------
# Front matter and back matter
# ---------------------------------------------------------------------------
def _add_front_matter(doc, src_abstract):
    label = doc.add_paragraph(style="MDPI Article")
    label.add_run("Course Project")

    title = doc.add_paragraph(style="MDPI Title")
    title.add_run("Modeling Information Propagation with a SIR-Type Model")

    authors = doc.add_paragraph(style="MDPI Authors")
    authors.add_run("Seif Eldin Mohamed ")
    sup = authors.add_run("1")
    sup.font.superscript = True
    authors.add_run(", Jana Sameh ")
    sup = authors.add_run("1")
    sup.font.superscript = True

    affil = doc.add_paragraph(style="MDPI Affil")
    num = affil.add_run("1")
    num.font.superscript = True
    affil.add_run(
        "\tMath 3 — Course Project, Egyptian Chinese University, Cairo, Egypt; "
        "Student IDs: 692501076 (S.E.M.); 692501200 (J.S.)"
    )
    corr = doc.add_paragraph(style="MDPI Affil")
    corr.add_run("\tCourse instructor: Dr. Marwa.")

    abstract = doc.add_paragraph(style="MDPI Abstract")
    label_run = abstract.add_run("Abstract: ")
    label_run.bold = True
    _copy_content(src_abstract, abstract)

    kw = doc.add_paragraph(style="MDPI Keywords")
    kw.add_run("Keywords: ").bold = True
    kw.add_run(
        "information propagation; SIR model; epidemic threshold; fake news; "
        "numerical simulation; Python"
    )

    msc = doc.add_paragraph(style="MDPI Keywords")
    msc.paragraph_format.space_before = Pt(0)
    msc.add_run("MSC: ").bold = True
    msc.add_run("34C60; 92D30; 91D30")

    _add_rule(doc)


def _add_back_matter(doc):
    _add_back_paragraph(
        doc,
        "Author Contributions",
        "Conceptualization, S.E.M. and J.S.; methodology, S.E.M.; software, S.E.M.; "
        "validation, J.S.; formal analysis, S.E.M. and J.S.; investigation, J.S.; "
        "data curation, S.E.M.; writing—original draft preparation, S.E.M. and J.S.; "
        "writing—review and editing, S.E.M. and J.S.; visualization, J.S.; supervision, "
        "Dr. Marwa. Both authors have read and agreed to the submitted version of the "
        "manuscript.",
        first=True,
    )
    _add_back_paragraph(doc, "Funding", "This project received no external funding.")
    # Keep the statements together so a lone statement is not stranded at the
    # bottom of a page.
    statements = [
        _add_back_paragraph(doc, "Institutional Review Board Statement", "Not applicable."),
        _add_back_paragraph(doc, "Informed Consent Statement", "Not applicable."),
        _add_back_paragraph(
            doc,
            "Data Availability Statement",
            "The simulation script, generated figures, and summary data are available in the "
            "project repository and are provided as supplementary material.",
        ),
        _add_back_paragraph(
            doc,
            "Acknowledgments",
            "The authors thank Dr. Marwa for her guidance and feedback throughout the Math 3 "
            "course project.",
        ),
    ]
    for statement in statements:
        statement.paragraph_format.keep_with_next = True
    _add_back_paragraph(doc, "Conflicts of Interest", "The authors declare no conflict of interest.")


def _add_references(doc):
    _add_heading(doc, None, "References", 1)
    refs = [
        [
            ("Kermack, W.O.; McKendrick, A.G. A Contribution to the Mathematical Theory of "
             "Epidemics. ", ""),
            ("Proc. R. Soc. A", "i"), (" ", ""), ("1927", "b"), (", ", ""),
            ("115", "i"), (", 700–721.", ""),
        ],
        [
            ("Daley, D.J.; Kendall, D.G. Epidemics and Rumours. ", ""),
            ("Nature", "i"), (" ", ""), ("1964", "b"), (", ", ""),
            ("204", "i"), (", 1118.", ""),
        ],
        [
            ("Hethcote, H.W. The Mathematics of Infectious Diseases. ", ""),
            ("SIAM Rev.", "i"), (" ", ""), ("2000", "b"), (", ", ""),
            ("42", "i"), (", 599–653.", ""),
        ],
        [
            ("Strogatz, S.H. ", ""), ("Nonlinear Dynamics and Chaos", "i"),
            (", 2nd ed.; Westview Press: Boulder, CO, USA, 2015.", ""),
        ],
        [
            ("SciPy Community. scipy.integrate.odeint Documentation. Available online: "
             "https://docs.scipy.org/doc/scipy/reference/generated/scipy.integrate.odeint.html "
             "(accessed on 26 November 2026).", ""),
        ],
        [
            ("Zhao, L.; Wang, J.; Chen, Y.; Wang, Q.; Cheng, J.; Cui, H. SIHR Rumor Spreading "
             "Model in Social Networks. ", ""),
            ("Physica A", "i"), (" ", ""), ("2012", "b"), (", ", ""),
            ("391", "i"), (", 2444–2453.", ""),
        ],
        [
            ("Vosoughi, S.; Roy, D.; Aral, S. The Spread of True and False News Online. ", ""),
            ("Science", "i"), (" ", ""), ("2018", "b"), (", ", ""),
            ("359", "i"), (", 1146–1151.", ""),
        ],
    ]
    for i, parts in enumerate(refs, 1):
        _add_reference(doc, i, parts)


# ---------------------------------------------------------------------------
# Main build
# ---------------------------------------------------------------------------
def build() -> None:
    if not SOURCE.exists():
        raise FileNotFoundError(
            f"{SOURCE.name} was not found. It should contain the original report content."
        )
    make_paper_figures.main()

    src = Document(str(SOURCE))
    children = list(src.element.body.iterchildren())

    def p(i):
        from docx.text.paragraph import Paragraph
        return Paragraph(children[i], src)

    def tbl(i):
        from docx.table import Table
        return Table(children[i], src)

    doc = Document()

    # Page geometry ---------------------------------------------------------
    sec = doc.sections[0]
    sec.page_width = Cm(21)
    sec.page_height = Cm(29.7)
    sec.left_margin = Cm(1.26)
    sec.right_margin = Cm(1.26)
    sec.top_margin = Cm(3.45)
    sec.bottom_margin = Cm(2.6)
    sec.header_distance = Cm(1.6)
    sec.footer_distance = Cm(0.7)
    sec.different_first_page_header_footer = True

    # Styles ----------------------------------------------------------------
    normal = doc.styles["Normal"]
    _set_style_font(normal, FONT, 10)
    normal.paragraph_format.space_before = Pt(0)
    normal.paragraph_format.space_after = Pt(0)
    normal.paragraph_format.line_spacing = Pt(12.6)

    _add_style(doc, "MDPI Article", size=10, italic=True)
    _set_para(doc.styles["MDPI Article"], left=Cm(0), first=Cm(0), before=Pt(4), after=Pt(2),
              line=Pt(12.6), align=WD_ALIGN_PARAGRAPH.LEFT, keep_next=True,
              line_rule=WD_LINE_SPACING.AT_LEAST)

    _add_style(doc, "MDPI Title", size=18, bold=True)
    _set_para(doc.styles["MDPI Title"], left=Cm(0), first=Cm(0), before=Pt(0), after=Pt(8),
              line=Pt(18.7), align=WD_ALIGN_PARAGRAPH.LEFT, keep_next=True,
              line_rule=WD_LINE_SPACING.AT_LEAST)

    _add_style(doc, "MDPI Authors", size=10, bold=True)
    _set_para(doc.styles["MDPI Authors"], left=Cm(0), first=Cm(0), before=Pt(0), after=Pt(4),
              line=Pt(12.6), align=WD_ALIGN_PARAGRAPH.LEFT, keep_next=True,
              line_rule=WD_LINE_SPACING.AT_LEAST)

    _add_style(doc, "MDPI Affil", size=8)
    _set_para(doc.styles["MDPI Affil"], left=Cm(4.61 + 0.47), first=Cm(-0.47), before=Pt(0),
              after=Pt(2), line=Pt(10.8), align=WD_ALIGN_PARAGRAPH.LEFT,
              line_rule=WD_LINE_SPACING.AT_LEAST)

    _add_style(doc, "MDPI Abstract", size=9)
    _set_para(doc.styles["MDPI Abstract"], left=BODY_LEFT, first=Cm(0), before=Pt(8),
              after=Pt(4), line=Pt(13.0), align=WD_ALIGN_PARAGRAPH.JUSTIFY,
              line_rule=WD_LINE_SPACING.AT_LEAST)

    _add_style(doc, "MDPI Keywords", size=9)
    _set_para(doc.styles["MDPI Keywords"], left=BODY_LEFT, first=Cm(0), before=Pt(2),
              after=Pt(2), line=Pt(13.0), align=WD_ALIGN_PARAGRAPH.LEFT,
              line_rule=WD_LINE_SPACING.AT_LEAST)

    _add_style(doc, "MDPI Rule", size=1)
    _set_para(doc.styles["MDPI Rule"], left=BODY_LEFT, right=Cm(0), first=Cm(0),
              before=Pt(6), after=Pt(2), line=Pt(1), align=WD_ALIGN_PARAGRAPH.LEFT)

    _add_style(doc, "MDPI Heading 1", size=10, bold=True)
    _set_para(doc.styles["MDPI Heading 1"], left=BODY_LEFT, first=Cm(0), before=Pt(12),
              after=Pt(3), line=Pt(12.6), align=WD_ALIGN_PARAGRAPH.LEFT, keep_next=True,
              line_rule=WD_LINE_SPACING.AT_LEAST)

    _add_style(doc, "MDPI Heading 2", size=10, italic=True)
    _set_para(doc.styles["MDPI Heading 2"], left=BODY_LEFT, first=Cm(0), before=Pt(9),
              after=Pt(2), line=Pt(12.6), align=WD_ALIGN_PARAGRAPH.LEFT, keep_next=True,
              line_rule=WD_LINE_SPACING.AT_LEAST)

    _add_style(doc, "MDPI Body", size=10)
    _set_para(doc.styles["MDPI Body"], left=BODY_LEFT, first=Cm(0.75), before=Pt(0),
              after=Pt(0), line=Pt(12.6), align=WD_ALIGN_PARAGRAPH.JUSTIFY,
              line_rule=WD_LINE_SPACING.AT_LEAST)

    _add_style(doc, "MDPI List", size=10)
    _set_para(doc.styles["MDPI List"], left=Cm(4.61 + 0.82), first=Cm(-0.82), before=Pt(0),
              after=Pt(0), line=Pt(12.6), align=WD_ALIGN_PARAGRAPH.JUSTIFY,
              line_rule=WD_LINE_SPACING.AT_LEAST)
    doc.styles["MDPI List"].paragraph_format.tab_stops.add_tab_stop(
        Cm(4.61 + 0.82), WD_TAB_ALIGNMENT.LEFT
    )

    _add_style(doc, "MDPI Equation", size=10)
    _set_para(doc.styles["MDPI Equation"], left=BODY_LEFT, first=Cm(0), before=Pt(4),
              after=Pt(4), line=1.0, align=WD_ALIGN_PARAGRAPH.LEFT)

    _add_style(doc, "MDPI Figure", size=10)
    _set_para(doc.styles["MDPI Figure"], left=BODY_LEFT, first=Cm(0), before=Pt(6),
              after=Pt(2), line=1.0, align=WD_ALIGN_PARAGRAPH.CENTER, keep_next=True)

    _add_style(doc, "MDPI Caption", size=9)
    _set_para(doc.styles["MDPI Caption"], left=BODY_LEFT, first=Cm(0), before=Pt(3),
              after=Pt(10), line=Pt(10.8), align=WD_ALIGN_PARAGRAPH.LEFT,
              line_rule=WD_LINE_SPACING.AT_LEAST)

    _add_style(doc, "MDPI Table Caption", size=9)
    _set_para(doc.styles["MDPI Table Caption"], left=BODY_LEFT, first=Cm(0), before=Pt(8),
              after=Pt(3), line=Pt(10.8), align=WD_ALIGN_PARAGRAPH.LEFT, keep_next=True,
              line_rule=WD_LINE_SPACING.AT_LEAST)

    _add_style(doc, "MDPI Table", size=8)
    _set_para(doc.styles["MDPI Table"], left=Cm(0), first=Cm(0), before=Pt(0),
              after=Pt(0), line=1.0, align=WD_ALIGN_PARAGRAPH.LEFT)

    _add_style(doc, "MDPI Code", size=8, font=MONO)
    _set_para(doc.styles["MDPI Code"], left=BODY_LEFT, right=Cm(0), first=Cm(0),
              before=Pt(6), after=Pt(6), line=Pt(9.6), align=WD_ALIGN_PARAGRAPH.LEFT,
              line_rule=WD_LINE_SPACING.AT_LEAST)

    _add_style(doc, "MDPI Back", size=9)
    _set_para(doc.styles["MDPI Back"], left=BODY_LEFT, first=Cm(0), before=Pt(0),
              after=Pt(6), line=Pt(10.8), align=WD_ALIGN_PARAGRAPH.JUSTIFY,
              line_rule=WD_LINE_SPACING.AT_LEAST)

    _add_style(doc, "MDPI Reference", size=9)
    _set_para(doc.styles["MDPI Reference"], left=Cm(4.61 + 0.55), first=Cm(-0.55),
              before=Pt(0), after=Pt(3), line=Pt(11.4), align=WD_ALIGN_PARAGRAPH.LEFT,
              line_rule=WD_LINE_SPACING.AT_LEAST)

    # Header / footer -------------------------------------------------------
    _build_first_page_header(sec)
    _build_default_header(sec)
    _build_first_page_footer(sec)
    _build_default_footer(sec)

    # Front matter ----------------------------------------------------------
    _add_front_matter(doc, p(15))
    # The sidebar is anchored to the first paragraph so it stays on page 1.
    _add_sidebar(doc.paragraphs[0])

    # Body ------------------------------------------------------------------
    _add_heading(doc, p(19), "1. Introduction", 1)
    _add_body(doc, p(20), citation="1,2")
    _add_body(doc, p(21))
    _add_list(doc, p(22), "1.")
    _add_list(doc, p(23), "2.")
    _add_list(doc, p(24), "3.")
    _add_body(doc, p(25), citation="3")

    _add_heading(doc, p(29), "2. The Model", 1)
    _add_heading(doc, p(31), "2.1. Variables", 2)
    _add_body(doc, p(32))
    _add_equation(doc, p(33), 1)
    _add_table_caption(doc, 1, "Variables of the ISS/SIR model.")
    _add_table(doc, tbl(34), [2358, 5502], [WD_ALIGN_PARAGRAPH.LEFT, WD_ALIGN_PARAGRAPH.LEFT])
    _add_body(doc, p(35))
    _add_equation(doc, p(36), 2)
    _add_body(doc, p(37))

    _add_heading(doc, p(40), "2.2. Parameters", 2)
    _add_table_caption(doc, 2, "Baseline parameter values.")
    _add_table(
        doc, tbl(41), [1886, 4087, 1887],
        [WD_ALIGN_PARAGRAPH.LEFT, WD_ALIGN_PARAGRAPH.LEFT, WD_ALIGN_PARAGRAPH.CENTER],
    )
    _add_body(doc, p(42))

    _add_heading(doc, p(45), "2.3. Differential Equations", 2)
    _add_body(doc, p(46))
    _add_equation(doc, p(47), 3)
    _add_body(doc, p(48))
    _add_body(doc, p(49))

    _add_heading(doc, p(52), "2.4. The Reproduction Number", 2)
    _add_body(doc, p(53))
    _add_equation(doc, p(54), 4)
    _add_body(doc, p(55))
    _add_equation(doc, p(56), 5)
    _add_body(doc, p(57))

    _add_heading(doc, p(62), "3. Numerical Solution", 1)
    _add_body(doc, p(63))
    _add_code(doc, p(64))
    _add_body(doc, p(65))
    _add_body(doc, p(66), citation="5")
    _add_body(doc, p(67))
    _add_list(doc, p(68), "1.")
    _add_list(doc, p(69), "2.")

    _add_heading(doc, p(73), "4. Results", 1)
    _add_heading(doc, p(75), "4.1. Baseline Scenario", 2)
    _add_body(doc, p(78))
    _add_body(doc, p(79))
    _add_figure(
        doc, PAPER_FIG_DIR / "baseline.png", 1,
        "Baseline dynamics of the ISS model with β = 0.4 and γ = 0.1 (R₀ = 4). Active "
        "spreaders peak at 4,037 on day 27.2, and 94.2% of the population has heard the "
        "information by day 60.",
    )

    _add_heading(doc, p(82), "4.2. Experiment A — High Virality (“Fake News”)", 2)
    _add_body(doc, p(85))
    _add_list(doc, p(86), "•")
    _add_list(doc, p(87), "•")
    _add_list(doc, p(88), "•")
    _add_body(doc, p(89), citation="6,7")
    _add_figure(
        doc, PAPER_FIG_DIR / "experiment_A_fake_news.png", 2,
        "Experiment A (high virality): β = 0.8 and γ = 0.1 (R₀ = 8). The spreader peak "
        "rises to 6,152 on day 12.9, and 99.3% of the population is reached by day 60.",
    )

    _add_heading(doc, p(92), "4.3. Experiment B — Fast Fact-Checking and Moderation", 2)
    _add_body(doc, p(95))
    _add_list(doc, p(96), "•")
    _add_list(doc, p(97), "•")
    _add_body(doc, p(98))
    _add_figure(
        doc, PAPER_FIG_DIR / "experiment_B_fact_checking.png", 3,
        "Experiment B (fast fact-checking): β = 0.4 and γ = 0.5 (R₀ = 0.8). The outbreak "
        "is suppressed; active spreaders decline from day 0 and only about 49 people "
        "(0.5%) are reached. The inset zooms in on the small outbreak.",
    )

    _add_heading(doc, p(101), ("4.4. Experiment C — The ", " Experiment"), 2)
    _add_body(doc, p(104))
    _add_figure(
        doc, PAPER_FIG_DIR / "experiment_C_r0.png", 4,
        "Experiment C: the reproduction number decides the outcome. Left: β = 0.1, "
        "γ = 0.2 (R₀ = 0.5), the information dies out. Right: β = 0.3, γ = 0.1 (R₀ = 3.0), "
        "the information goes viral.",
        width=BODY_WIDTH,
    )
    _add_table_caption(doc, 3, "Results of the two Experiment C scenarios.")
    _add_table(
        doc, tbl(105), [2044, 786, 786, 786, 1100, 1022, 1336],
        [WD_ALIGN_PARAGRAPH.LEFT] + [WD_ALIGN_PARAGRAPH.CENTER] * 6,
    )
    _add_body(doc, p(106))

    _add_heading(doc, p(109), "4.5. Bonus — The Epidemic Threshold", 2)
    _add_body(doc, p(112))
    _add_figure(
        doc, PAPER_FIG_DIR / "threshold_bonus.png", 5,
        "The epidemic threshold. Final reach and peak prevalence after 365 days as "
        "functions of R₀ (γ = 0.1). Both quantities are essentially zero below R₀ = 1 and "
        "rise sharply above it.",
        width=BODY_WIDTH,
    )

    _add_heading(doc, p(115), "4.6. Summary of All Runs", 2)
    _add_table_caption(doc, 4, "Summary of all simulation runs.")
    _add_table(
        doc, tbl(116), [2201, 786, 786, 786, 1100, 1022, 1179],
        [WD_ALIGN_PARAGRAPH.LEFT] + [WD_ALIGN_PARAGRAPH.CENTER] * 6,
    )
    _add_body(doc, p(117))

    _add_heading(doc, p(122), "5. Discussion", 1)
    _add_body(doc, p(123), citation="3")
    _add_body(doc, p(124))
    _add_list(doc, p(125), "•")
    _add_list(doc, p(126), "•")
    _add_body(doc, p(127), citation="4")
    _add_heading(doc, p(129), "5.1. Limitations", 2)
    _add_body(doc, p(130))
    _add_list(doc, p(131), "•")
    _add_list(doc, p(132), "•")
    _add_list(doc, p(133), "•")
    _add_list(doc, p(134), "•")
    _add_list(doc, p(135), "•")
    _add_body(doc, p(136))

    _add_heading(doc, p(141), "6. Conclusions", 1)
    _add_body(doc, p(142))
    _add_body(doc, p(143))

    _add_back_matter(doc)
    _add_references(doc)

    _add_heading(doc, p(155), "Appendix A. Key Code", 1)
    _add_body(doc, p(156))
    _add_code(doc, p(157))
    _add_body(doc, p(158))
    _add_code(doc, lines=[
        "pip install -r requirements.txt",
        "python info_propagation.py",
        "python build_report.py",
    ])

    # Document properties and field updates --------------------------------
    props = doc.core_properties
    props.title = "Modeling Information Propagation with a SIR-Type Model"
    props.author = "Seif Eldin Mohamed; Jana Sameh"
    props.subject = "Math 3 — Course Project, Egyptian Chinese University"
    props.keywords = "information propagation; SIR model; epidemic threshold; fake news"
    props.comments = "Journal-style course project report"
    props.last_modified_by = "Seif Eldin Mohamed"

    settings = doc.settings.element
    update = OxmlElement("w:updateFields")
    update.set(qn("w:val"), "true")
    settings.append(update)

    doc.save(str(TARGET))
    print(f"Saved {TARGET}")


if __name__ == "__main__":
    build()
