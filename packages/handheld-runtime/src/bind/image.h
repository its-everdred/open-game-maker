#ifndef OGM_BIND_IMAGE_H
#define OGM_BIND_IMAGE_H

#include "gfx.h"
#include "ogm.h"
#include "quickjs.h"

int ogm_install_images(ogm_rt_t *rt);
const ogm_image_t *ogm_image_get(JSContext *ctx, JSValueConst value);

#endif
