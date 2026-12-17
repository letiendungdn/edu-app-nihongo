#!/usr/bin/env python3
"""Convert the official JMdict_e gzip XML to normalized JSON Lines."""
import gzip
import json
import sys
import xml.etree.ElementTree as ET


XML_LANG = "{http://www.w3.org/XML/1998/namespace}lang"


def values(parent, tag):
    return [element.text or "" for element in parent.findall(tag)]


def local_attributes(element):
    return {
        key.rsplit("}", 1)[-1]: value
        for key, value in element.attrib.items()
    }


def entry_record(entry):
    written_forms = []
    for element in entry.findall("k_ele"):
        written_forms.append({
            "text": values(element, "keb")[0],
            "info": values(element, "ke_inf"),
            "priority": values(element, "ke_pri"),
        })

    reading_forms = []
    for element in entry.findall("r_ele"):
        reading_forms.append({
            "text": values(element, "reb")[0],
            "noKanji": element.find("re_nokanji") is not None,
            "restrictions": values(element, "re_restr"),
            "info": values(element, "re_inf"),
            "priority": values(element, "re_pri"),
        })

    senses = []
    for element in entry.findall("sense"):
        glosses = [
            {"text": gloss.text or "", **local_attributes(gloss)}
            for gloss in element.findall("gloss")
        ]
        senses.append({
            "writtenRestrictions": values(element, "stagk"),
            "readingRestrictions": values(element, "stagr"),
            "partOfSpeech": values(element, "pos"),
            "crossReferences": values(element, "xref"),
            "antonyms": values(element, "ant"),
            "fields": values(element, "field"),
            "misc": values(element, "misc"),
            "info": values(element, "s_inf"),
            "dialects": values(element, "dial"),
            "sourceLanguages": [
                {"text": source.text or "", **local_attributes(source)}
                for source in element.findall("lsource")
            ],
            "glosses": glosses,
        })

    written_texts = [form["text"] for form in written_forms]
    reading_texts = [form["text"] for form in reading_forms]
    english_glosses = [
        gloss["text"]
        for sense in senses
        for gloss in sense["glosses"]
        if gloss.get("lang", "eng") == "eng"
    ]

    return {
        "entSeq": int(values(entry, "ent_seq")[0]),
        "writtenForms": written_texts,
        "readingForms": reading_texts,
        "entryData": {
            "writtenForms": written_forms,
            "readingForms": reading_forms,
            "senses": senses,
        },
        "searchText": " ".join(written_texts + reading_texts + english_glosses),
    }


def main(source_path):
    count = 0
    with gzip.open(source_path, "rb") as source:
        for _, element in ET.iterparse(source, events=("end",)):
            if element.tag != "entry":
                continue
            print(json.dumps(entry_record(element), ensure_ascii=False))
            count += 1
            element.clear()
    print(f"Parsed {count} JMdict entries.", file=sys.stderr)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: jmdict_to_jsonl.py JMdict_e.gz")
    main(sys.argv[1])
