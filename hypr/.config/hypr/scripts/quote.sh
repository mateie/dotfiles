#!/bin/sh
quotes='Deep into that darkness peering, long I stood there wondering, fearing.|Edgar Allan Poe
All that we see or seem is but a dream within a dream.|Edgar Allan Poe
I have been one acquainted with the night.|Robert Frost
The heart asks pleasure first, and then, excuse from pain.|Emily Dickinson
The night is darkening round me.|Emily Brontë
There is a pleasure in the pathless woods.|Lord Byron
If Winter comes, can Spring be far behind?|Percy Bysshe Shelley
We are such stuff as dreams are made on.|William Shakespeare
Hell is empty and all the devils are here.|William Shakespeare
Beware; for I am fearless, and therefore powerful.|Mary Shelley'

count=$(printf '%s\n' "$quotes" | wc -l)
line=$(printf '%s\n' "$quotes" | sed -n "$(( $(date +%-H) % count + 1 ))p")
text=${line%|*}
author=${line#*|}
printf '<i>“%s”</i>\n<span size="small">— %s</span>\n' "$text" "$author"
