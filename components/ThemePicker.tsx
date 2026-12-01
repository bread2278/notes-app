"use client";

import { PaletteIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { THEMES, isThemeId } from "@/lib/themes";
import { useTheme } from "@/lib/use-theme";

/**
 * "Theme" button and menu. Keyboard support comes from Base UI's Menu:
 * Enter/Space/Arrow keys open it, arrows/Home/End/typeahead move, Enter or
 * Space picks, Esc closes and returns focus to the button. Items are
 * menuitemradio with aria-checked, so screen readers announce the current one.
 */
export default function ThemePicker() {
  const [theme, setTheme] = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" aria-label="Theme" />}
      >
        <PaletteIcon aria-hidden="true" />
        {/* Icon only on narrow screens; aria-label keeps the name. */}
        <span className="hidden sm:inline">Theme</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={theme}
            onValueChange={(value) => {
              if (isThemeId(value)) setTheme(value);
            }}
          >
            {THEMES.map((t) => (
              <DropdownMenuRadioItem
                key={t.id}
                value={t.id}
                // Close after picking (Enter, Space, or click); focus returns to the button.
                closeOnClick
                // A visible ring on the highlighted item, on top of the
                // background change, so keyboard focus is easy to follow.
                className="items-start gap-2.5 py-2 focus:ring-2 focus:ring-ring focus:ring-inset"
              >
                <Swatch {...t.swatch} />
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">{t.name}</span>
                  <span className="text-xs text-muted-foreground">{t.description}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Background, card, and accent colors of a theme, as a small preview tile. */
function Swatch({ background, card, accent }: { background: string; card: string; accent: string }) {
  return (
    <span
      aria-hidden="true"
      className="mt-0.5 flex size-7 shrink-0 items-end justify-center overflow-hidden rounded-md p-1 ring-1 ring-foreground/25"
      style={{ background }}
    >
      <span className="flex h-3.5 w-full flex-col overflow-hidden rounded-sm" style={{ background: card }}>
        <span className="h-1 w-full" style={{ background: accent }} />
      </span>
    </span>
  );
}
