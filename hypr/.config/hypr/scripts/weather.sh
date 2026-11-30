#!/bin/sh
# Prints weather like "☀️ 12°C", or a single space when offline
w=$(curl -sf 'wttr.in/?format=%c+%t' | sed 's/+//')
echo "${w:- }"
