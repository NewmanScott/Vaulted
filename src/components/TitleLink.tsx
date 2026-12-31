import type { ComponentProps } from "react";
import { followInApp, navigate, titlePath } from "../lib/titleUrl";

interface TitleLinkProps extends Omit<ComponentProps<"a">, "href" | "onClick"> {
  igdbId: number;
  /** Called once the title's page is open in this tab. */
  onOpened?: () => void;
}

/** A link to a title's page. */
export function TitleLink({ igdbId, onOpened, ...props }: TitleLinkProps) {
  const path = titlePath(igdbId);
  return (
    <a
      {...props}
      href={path}
      onClick={(e) =>
        followInApp(e, () => {
          navigate(path);
          onOpened?.();
        })
      }
    />
  );
}
