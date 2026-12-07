#!/usr/bin/env python3
"""What the public GitHub copy must never carry: other people's personal contact details.

The GitHub Pages site is public. Names, titles, companies and office phone numbers stay; a person's email
address, mobile number and photo, and the free-text notes of the contact log, do not. Used two ways:

  python3 -I scripts/public_strip.py <artifact file dir> <repo dir>
      copies the Client Networks data files (cnet-*.js) from a build of the artifact into the repo with
      every person's "email" and "photo" emptied.

  from public_strip import scrub_key
      export_portal.py calls it on each portal data key before writing data/portal.json.
"""
import json, os, re, sys

EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
PHONE = re.compile(r"(?<![\w.])(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}(?!\d)")
CNET_FILES = ["cnet-data.js", "cnet-circle.js", "cnet-more.js", "cnet-batch2.js", "cnet-batch3.js",
              "cnet-batch4.js", "cnet-batch5.js", "cnet-batch6.js"]
# keys whose text is scrubbed of every email address and phone number
TEXT_KEYS = {"bdp-projects", "bdp-calendar", "bdp-gameplan", "bdp-cal-done", "bdp-cnet-edits", "bdp-cnet-logs", "bdp-reports"}
PERSON_FIELDS = {"email", "emailStatus", "phone", "mobile", "cell", "photo", "gmailId"}


def strip_cnet_js(text):
    """Empty every "email" and "photo" value in a Client Networks data file (JSON inside a JS wrapper)."""
    text = re.sub(r'("(?:email|photo)":\s*)"(?:[^"\\]|\\.)*"', r'\1""', text)
    return EMAIL.sub("", text)


def _walk(o, key):
    if isinstance(o, dict):
        out = {}
        for k, v in o.items():
            if k in PERSON_FIELDS and isinstance(v, str):
                out[k] = ""
            elif key == "bdp-cnet-logs" and k == "note" and isinstance(v, str):
                out[k] = ""            # what was said on a call or in an email stays private
            else:
                out[k] = _walk(v, key)
        return out
    if isinstance(o, list):
        return [_walk(v, key) for v in o]
    if isinstance(o, str):
        return PHONE.sub("[phone hidden]", EMAIL.sub("[email hidden]", o))
    return o


def scrub_key(key, value):
    """value is the stored JSON string of one portal data key; returns the string to publish."""
    if key not in TEXT_KEYS:
        return value
    try:
        data = json.loads(value)
    except ValueError:
        return PHONE.sub("[phone hidden]", EMAIL.sub("[email hidden]", value))
    return json.dumps(_walk(data, key), ensure_ascii=False, separators=(",", ":"))


def main():
    src, dest = sys.argv[1], sys.argv[2]
    for f in CNET_FILES:
        t = open(os.path.join(src, f), encoding="utf-8").read()
        out = strip_cnet_js(t)
        open(os.path.join(dest, f), "w", encoding="utf-8").write(out)
        print(f"{f}: {len(EMAIL.findall(t))} email addresses removed, {len(EMAIL.findall(out))} left")


if __name__ == "__main__":
    main()
