import { ContextMenu } from "@base-ui/react/context-menu";
import { ReactElement, ReactNode } from "react";

export interface ContextItem {
  label: string;
  icon?: ReactNode;
  action: () => void;
  element?: ReactNode;
}

export interface ContextMenuGroup {
  label: string;
  items: ContextItem[];
}

export default function AppContextMenu({
  children,
  groups,
}: {
  children: ReactElement;
  groups: ContextMenuGroup[];
}) {
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger render={children}></ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Positioner className="outline-hidden">
          <ContextMenu.Popup className="origin-(--transform-origin) border border-neutral-950 bg-white py-1 text-neutral-950 shadow-[0.25rem_0.25rem_0] shadow-black/12 outline-hidden transition-[scale,opacity] duration-100 ease-out data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0 dark:border-white dark:bg-neutral-950 dark:text-white dark:shadow-none">
            {groups.map((group, idx) => (
              <>
                {idx > 0 && <ContextMenu.Separator className={"h-px w-full"} />}
                {group.items.map((item) => (
                  <ContextMenu.Item className={"flex"} onClick={item.action}>
                    {item?.icon && item.icon}
                    <span>
                    {item.label}
                    </span>
                  </ContextMenu.Item>
                ))}
              </>
            ))}
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
