#!/bin/bash
# Ötüken - the titans' own calls when selected / ordered (owner 2026-12-23: a dragon roars, an eagle shrieks in anger, a giant
# growls very deep). Only pitched and layered from our own synthesized sounds in assets/sfx (tools/gen-myth-audio.mjs).
# Run from the project folder: bash tools/gen-titan-sounds.sh
cd assets/sfx || exit 1
END='alimiter=limit=0.8:level=0,loudnorm=I=-17:TP=-2:LRA=7'
slow() { echo "aresample=44100,asetrate=44100*$1,aresample=44100"; }   # deeper and longer (rate < 1), sharper (rate > 1)
mk() { local out=$1; shift; ffmpeg -y -v error "$@" -ar 44100 -ac 1 -b:a 64k -map_metadata -1 "$out.mp3" && echo "$out"; }
# giants: two growls an octave apart, drive; the body is lifted at 220 / 650 Hz so that a laptop's speakers carry it too
dev() { mk "$1" -i "$2.mp3" -i "$3.mp3" -filter_complex "[0]$(slow $4)[a];[1]$(slow $5),volume=0.6[b];[a][b]amix=2:normalize=0,volume=1.8,asoftclip=type=tanh,highpass=f=65:p=2,equalizer=f=220:t=q:w=0.8:g=9,equalizer=f=650:t=q:w=1:g=6,lowpass=f=3200,atrim=0:$6,afade=t=out:st=$(awk "BEGIN{print $6-0.4}"):d=0.4,$END"; }
dev dev_hirilti1 tepegoz_growl1 tepegoz_growl2 0.86 0.62 2.0
dev dev_hirilti2 tepegoz_growl2 tepegoz_growl1 0.80 0.58 2.1
dev dev_hirilti3 tepegoz_growl1 tepegoz_roar1 0.72 0.55 2.2
dev dev_ofke1 tepegoz_roar1 tepegoz_growl2 0.84 0.70 2.3
dev dev_ofke2 tepegoz_roar2 tepegoz_growl1 0.80 0.66 2.3
# dragons
ejder() { mk "$1" -i evren_roar1.mp3 -i "$2.mp3" -filter_complex "[0]$(slow $3)[a];[1]$(slow $4),volume=0.5[b];[a][b]amix=2:normalize=0,volume=1.6,asoftclip=type=tanh,highpass=f=65:p=2,equalizer=f=260:t=q:w=0.8:g=8,equalizer=f=900:t=q:w=1:g=6,atrim=0:$5,afade=t=out:st=$(awk "BEGIN{print $5-0.6}"):d=0.6,$END"; }
ejder ejder_kukre1 tepegoz_roar1 0.88 0.75 2.6
ejder ejder_kukre2 tepegoz_roar2 0.78 0.82 2.8
# eagles: two cries on top of each other with a rasp, cut short and angry
kartal() { mk "$1" -i "$2.mp3" -i "$3.mp3" -i wolf_snarl1.mp3 -filter_complex "[0]$(slow $4)[a];[1]$(slow $5),adelay=90,volume=0.7[b];[2]$(slow 1.3),highpass=f=700,volume=0.35[c];[a][b][c]amix=3:normalize=0,volume=1.7,asoftclip=type=tanh,treble=g=3:f=3000,atrim=0:$6,afade=t=out:st=$(awk "BEGIN{print $6-0.4}"):d=0.4,$END"; }
kartal kartal_ofke1 tugrul_cry1 tugrul_cry2 1.10 0.84 1.7
kartal kartal_ofke2 tugrul_cry2 tugrul_cry1 1.04 0.78 1.6
# the far-fighting titans that are no birds: Kimera (lion and dragon), the nine-tailed fox
mk kimera_kukre1 -i evren_roar1.mp3 -i wolf_snarl2.mp3 -filter_complex "[0]$(slow 1.22)[a];[1]$(slow 0.6),volume=0.9[b];[a][b]amix=2:normalize=0,volume=1.5,asoftclip=type=tanh,atrim=0:2.0,afade=t=out:st=1.5:d=0.5,$END"
mk tilki_hirla1 -i wolf_snarl3.mp3 -i wolf_yelp1.mp3 -filter_complex "[0]$(slow 0.66)[a];[1]$(slow 0.7),adelay=350,volume=0.7[b];[a][b]amix=2:normalize=0,volume=1.6,asoftclip=type=tanh,atrim=0:1.8,afade=t=out:st=1.3:d=0.5,$END"
