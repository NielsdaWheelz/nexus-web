# fitted image transpose differs from the original

the desktop chromium replay of candidate `a68f391b` found a fitted pixel error of 175 on the asymmetric exif orientation 5 chart. the original image matched the reference with zero error. orientations 1 through 4 passed. the fitted and original geometry were both correct.

reproduce with the fitted-worker desktop replay. compare the current bitmap, the same bitmap before canvas transfer and a direct canvas draw of the validated frame. verify all eight transforms, both colour profiles and the transparency cases on the selected path. replay the result on the galaxy s22.
