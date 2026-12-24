Each line: id|translation, or ~English|translation. Later files win. Then: node tools/build_lang.cjs (-v lists what is missing)
Spanish ids are in keys.json. Japanese and every later language: the id is the place in all.json (0 first). Only ever add to its end.
New English in the app: add ~English|... to the last file of each language.
