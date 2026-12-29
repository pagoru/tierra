# Filament

The spool button in the header lists your spools, on shelves by material or as cards, with search.

## A spool

Name, material, color, size (250 g to 3 kg), plastic or cardboard, the weight of the empty spool and the weight on the scale. Left = scale − empty spool − used since weighing. A new weight on the scale starts over. At 10% or less a spool is marked low.

Empty spool weights by brand are approximate (`app/client/filament/spools.ts`); type over them with your own.

## Printing

In the Print tab, pick a part and a spool to see whether it is enough. "Mark as printed" takes the part's solid mass plus supports and scrap (3 g unless changed) from the spool.

Not built: real amounts from a slicer, and taking filament while the printer prints (issue 0006).

## The file

`spools.json` in the [settings](settings.md) folder, one commit per change (`app/cad/src/filament.rs`).
