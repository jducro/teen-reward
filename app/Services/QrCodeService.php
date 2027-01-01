<?php

namespace App\Services;

use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Illuminate\Support\HtmlString;
use Illuminate\Support\Str;

class QrCodeService
{
    private const SIZE = 240;

    private const MARGIN = 4;

    /**
     * Draw a URL as an SVG element, ready to be placed in a page.
     */
    public function svg(string $url): HtmlString
    {
        $renderer = new ImageRenderer(new RendererStyle(self::SIZE, self::MARGIN), new SvgImageBackEnd);
        $document = (new Writer($renderer))->writeString($url);

        return new HtmlString('<svg'.Str::after($document, '<svg'));
    }
}
