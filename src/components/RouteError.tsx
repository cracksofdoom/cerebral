import { TriangleAlert } from "lucide-react";
import { isRouteErrorResponse, Link, useRouteError } from "react-router";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api";
import { EmptyState } from "./EmptyState";

export function RouteError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : errorMessage(error);
  return (
    <div className="flex h-dvh items-center justify-center">
      <EmptyState
        icon={TriangleAlert}
        title="This screen hit a problem"
        action={
          <Button asChild variant="outline">
            <Link to="/">Back to your notebooks</Link>
          </Button>
        }
      >
        {message}
      </EmptyState>
    </div>
  );
}

export function NotFound() {
  return (
    <EmptyState
      icon={TriangleAlert}
      title="Nothing here"
      className="h-full"
      action={
        <Button asChild variant="outline">
          <Link to="/">Back to your notebooks</Link>
        </Button>
      }
    >
      That page doesn’t exist, or it was deleted.
    </EmptyState>
  );
}
