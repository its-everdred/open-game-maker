/* Generated from packages/sdk/src/mini/subset.json by scripts/gen-subset.mjs. */
#ifndef OGM_MINI_SUBSET_GEN_H
#define OGM_MINI_SUBSET_GEN_H

#define OGM_MINI_CANVAS { "width", "height", "getContext" }
#define OGM_MINI_CONTEXT { "drawImage", "fillRect", "clearRect", "fillText", "save", "restore", "fillStyle", "font", "textAlign", "textBaseline", "globalAlpha", "globalCompositeOperation", "translate", "scale", "imageSmoothingEnabled" }
#define OGM_MINI_FRAME { "requestAnimationFrame", "cancelAnimationFrame", "performance.now" }
#define OGM_MINI_BITMAP { "width", "height", "close" }
#define OGM_MINI_SDK { "loadImage", "registerBitmapFont" }
#define OGM_MINI_MAX_IMAGE_EDGE 512
#define OGM_MINI_MAX_SAVE_DEPTH 32
#define OGM_MINI_UNAVAILABLE_FMT "mini subset: %s is not available"

#endif
