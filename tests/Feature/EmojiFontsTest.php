<?php

namespace Tests\Feature;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class EmojiFontsTest extends TestCase
{
    /**
     * @return array<string, array{string}>
     */
    public static function fontStacks(): array
    {
        return [
            'application' => ['css/app.css'],
            'captive portal' => ['views/portal/index.blade.php'],
        ];
    }

    /**
     * Firefox on macOS draws some emoji, such as the shop bags, as a hexadecimal box unless an emoji font is named.
     */
    #[DataProvider('fontStacks')]
    public function test_the_font_stack_names_the_emoji_fonts(string $path): void
    {
        $this->assertStringContainsString(
            "sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji';",
            (string) file_get_contents(resource_path($path)),
        );
    }
}
