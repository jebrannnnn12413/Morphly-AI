from PIL import Image, ImageOps

from ..storage import Problem
from .inspectors import IMAGES, read_image


def flatten(im):
    rgba = im.convert("RGBA")
    background = Image.new("RGB", im.size, "white")
    background.paste(rgba, mask=rgba.getchannel("A"))
    return background


def transform(path, opt):
    im = read_image(path)
    if opt.tool == "crop":
        if (
            not opt.width
            or not opt.height
            or opt.left + opt.width > im.width
            or opt.top + opt.height > im.height
        ):
            raise Problem("Enter a crop rectangle inside the image.")
        im = im.crop((opt.left, opt.top, opt.left + opt.width, opt.top + opt.height))
    elif opt.width or opt.height:
        w = opt.width or max(1, round(opt.height * im.width / im.height))
        h = opt.height or max(1, round(opt.width * im.height / im.width))
        if w * h > 32_000_000:
            raise Problem("Use smaller dimensions.")
        im = im.resize((w, h), Image.Resampling.LANCZOS)
    if opt.tool == "grayscale":
        alpha = im.getchannel("A")
        im = ImageOps.grayscale(im).convert("RGBA")
        im.putalpha(alpha)
    if opt.tool == "rotate":
        im = im.rotate(-opt.angle, expand=True)
    if opt.tool == "background":
        try:
            from rembg import remove
        except ImportError:
            raise Problem("Install rembg[cpu] and its model to remove backgrounds.")
        im = remove(im)
    im.info.clear()
    return im


def image_file(path, dest, opt):
    im = transform(path, opt)
    fmt = dest.suffix[1:]
    if fmt not in IMAGES:
        raise Problem("Choose a supported image format.")
    if fmt in ("jpg", "jpeg", "bmp"):
        im = flatten(im)
    if fmt == "ico":
        im.thumbnail((256, 256))
    if fmt == "png" and opt.tool == "compress":
        im = im.quantize(colors=max(16, round(opt.quality * 2.55)))
    im.save(dest, quality=opt.quality, optimize=True)


def image_pdf(paths, dest, opt):
    frames = []
    for path in paths:
        im = flatten(transform(path, opt))
        if sum(i.width * i.height for i in frames) + im.width * im.height > 70_000_000:
            raise Problem("Choose fewer images or resize first.")
        frames.append(im)
    frames[0].save(
        dest,
        save_all=True,
        append_images=frames[1:],
        resolution=float(opt.dpi),
        quality=opt.quality,
    )
