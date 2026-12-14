import { Menu } from "@base-ui/react/menu";
import { PropsWithChildren, ReactNode } from "react";

export interface MenuItem {
  row: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}

export interface MenuItemGroup {
  label?: string;
  items: MenuItem[];
  separator?: boolean;
}

export interface SimpleMenuProps {
  menuItems: MenuItemGroup[];
  align?: "start" | "center" | "end";
  side?: "top" | "bottom" | "left" | "right";
  sideOffset?: number;
  alignOffset?: number;
  disabled?: boolean;
}

export default function SimpleMenu({
  children,
  menuItems,
  align = "end",
  side = "bottom",
  sideOffset = 6,
  alignOffset = -4,
  disabled = false,
}: PropsWithChildren<SimpleMenuProps>) {
  return (
    <Menu.Root>
      <Menu.Trigger
        disabled={disabled}
        className="cursor-default rounded-lg outline-hidden transition-colors duration-100 data-disabled:cursor-not-allowed data-disabled:opacity-60 data-popup-open:bg-[rgba(29,29,31,0.06)] motion-reduce:transition-none"
      >
        {children}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side={side}
          align={align}
          sideOffset={sideOffset}
          alignOffset={alignOffset}
          className="z-220 outline-hidden"
        >
          <Menu.Popup
            className="relative max-h-[min(70vh,28rem)] min-w-52 origin-(--transform-origin) overflow-y-auto overscroll-contain rounded-[11px] border border-black/[0.06] bg-[rgba(250,250,252,0.88)] p-1 text-[#1d1d1f] shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-10px_rgba(0,0,0,0.22)] outline-hidden backdrop-blur-2xl backdrop-saturate-150 transition-[transform,opacity] duration-[120ms] ease-[cubic-bezier(0.2,0.9,0.25,1)] data-ending-style:scale-[0.96] data-ending-style:opacity-0 data-starting-style:translate-y-[-2px] data-starting-style:scale-[0.96] data-starting-style:opacity-0 motion-reduce:transition-none"
          >
            {menuItems.map((group, groupIndex) => (
              <div key={groupIndex}>
                <Menu.Group>
                  {group.label !== undefined && (
                    <Menu.GroupLabel className="px-2.5 pt-1.5 pb-1 text-[11px] leading-4 font-medium text-[#8e8e93] select-none">
                      {group.label}
                    </Menu.GroupLabel>
                  )}
                  {group.items.map((item, itemIndex) => (
                    <Menu.Item
                      key={itemIndex}
                      onClick={item.onClick}
                      disabled={item.disabled}
                      className="flex min-h-8 cursor-default items-center gap-2.5 rounded-[7px] px-2.5 py-1.5 text-[13px] leading-4 text-[#1d1d1f] outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-[0.35] data-highlighted:bg-[#0a84ff] data-highlighted:text-white! data-highlighted:[&_*]:text-white!"
                    >
                      {item.row}
                    </Menu.Item>
                  ))}
                </Menu.Group>
                {(group.separator || groupIndex < menuItems.length - 1) && (
                  <Menu.Separator className="mx-2 my-1 h-px bg-[rgba(60,60,67,0.12)]" />
                )}
              </div>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
