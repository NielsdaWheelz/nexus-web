# fitted image transpose differs from the original

the desktop chromium replay of candidate `a68f391b` found a fitted pixel error of 175 on the asymmetric exif orientation 5 chart. the original image matched the reference with zero error. orientations 1 through 4 passed. the fitted and original geometry were both correct.

reproduce with the fitted-worker desktop replay. compare the current bitmap, the same bitmap before canvas transfer and a direct canvas draw of the validated frame. verify all eight transforms, both colour profiles and the transparency cases on the selected path. replay the result on the galaxy s22.

the comparison kept the worker's fitted bitmap and drew it through a 2d canvas. all 12 fixtures passed. the bitmaprenderer path failed. use the 2d draw at the editor occurrence and keep the worker, original custody and fitted dimensions. the reopened comparison manifest has sha256 `7206e7e7720375e0384f08631066ac210c142175749476b87447504d8b79b775`. the exact candidate still needs the handset replay.
