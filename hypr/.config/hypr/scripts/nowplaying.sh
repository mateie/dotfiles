#!/bin/sh
# Prints "Artist · Title", or a single space when nothing is playing
m=$(playerctl metadata --format '{{ artist }}  ·  {{ title }}' 2>/dev/null)
echo "${m:- }"
