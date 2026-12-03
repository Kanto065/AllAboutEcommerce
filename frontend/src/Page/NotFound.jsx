import { useRouteError } from "react-router-dom";
import { MdSearchOff } from "react-icons/md";
import { Empty } from "../Components/ui";

/** A wrong address, or a screen that failed: never a blank technical page. */
export default function NotFound() {
  const error = useRouteError();
  return (
    <main className="wrap min-h-[60svh] py-8">
      {error && error.status !== 404
        ? <Empty icon={<MdSearchOff />} title="This page did not load" text="Check your connection and try again." to="/" action="Back to the shop" />
        : <Empty icon={<MdSearchOff />} title="There is no page here" text="The link may be old or mistyped." />}
    </main>
  );
}
