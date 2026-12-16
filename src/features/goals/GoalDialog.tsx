import { type FormEvent, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { GoalStatus, GoalTarget, Source } from "@/lib/api";
import { dateInputToMs, formatPercent, msToDateInput } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useClearGoal, useSetGoal } from "./queries";

const DAY = 86_400_000;
const MINUTE_PRESETS = [10, 20, 30, 45, 60];

interface GoalDialogProps {
  source: Source;
  status?: GoalStatus;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function startOfToday(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

export function GoalDialog({ source, status, open, onOpenChange }: GoalDialogProps) {
  const setGoal = useSetGoal();
  const clearGoal = useClearGoal();
  const [kind, setKind] = useState<GoalTarget["kind"]>("dailyMinutes");
  const [minutes, setMinutes] = useState(20);
  const [date, setDate] = useState(() => msToDateInput(startOfToday() + 14 * DAY));

  useEffect(() => {
    if (!open) return;
    const target = status?.target;
    setKind(target?.kind ?? "dailyMinutes");
    if (target?.kind === "dailyMinutes") setMinutes(target.minutes);
    if (target?.kind === "finishBy") setDate(msToDateInput(target.deadline));
  }, [open, status]);

  const deadline = dateInputToMs(date);
  const daysLeft = deadline === null ? 0 : Math.round((deadline - startOfToday()) / DAY) + 1;
  const remaining = 1 - (source.progress ?? 0);
  const perDay = daysLeft > 0 ? remaining / daysLeft : 0;
  const pace =
    source.kind === "pdf" && source.totalUnits
      ? `about ${Math.max(1, Math.ceil(perDay * source.totalUnits))} pages a day`
      : `about ${formatPercent(perDay)} of it a day`;

  const valid = kind === "dailyMinutes" ? minutes >= 1 && minutes <= 600 : daysLeft >= 1;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    const target: GoalTarget =
      kind === "dailyMinutes"
        ? { kind: "dailyMinutes", minutes }
        : { kind: "finishBy", deadline: deadline ?? startOfToday() };
    setGoal.mutate({ sourceId: source.id, target }, { onSuccess: () => onOpenChange(false) });
  };

  const remove = () => clearGoal.mutate(source.id, { onSuccess: () => onOpenChange(false) });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Reading target</DialogTitle>
            <DialogDescription className="line-clamp-2">{source.title}</DialogDescription>
          </DialogHeader>

          <Tabs value={kind} onValueChange={(value) => setKind(value as GoalTarget["kind"])}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="dailyMinutes">Minutes a day</TabsTrigger>
              <TabsTrigger value="finishBy">Finish by a date</TabsTrigger>
            </TabsList>

            <TabsContent value="dailyMinutes" className="grid gap-3 pt-3">
              <div className="flex flex-wrap gap-2">
                {MINUTE_PRESETS.map((preset) => (
                  <Button
                    key={preset}
                    type="button"
                    size="sm"
                    variant="outline"
                    className={cn(
                      minutes === preset && "border-primary bg-accent text-accent-foreground",
                    )}
                    onClick={() => setMinutes(preset)}
                  >
                    {preset} min
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor="goal-minutes" className="sr-only">
                  Minutes per day
                </Label>
                <Input
                  id="goal-minutes"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={600}
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                  className="w-24"
                />
                <span className="text-sm text-muted-foreground">minutes every day</span>
              </div>
            </TabsContent>

            <TabsContent value="finishBy" className="grid gap-3 pt-3">
              <Label htmlFor="goal-date">Finish by</Label>
              <Input
                id="goal-date"
                type="date"
                min={msToDateInput(startOfToday())}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-48"
              />
              <p className="text-sm text-muted-foreground">
                {daysLeft >= 1
                  ? `You're ${formatPercent(source.progress)} through. That's ${pace} for ${daysLeft} ${daysLeft === 1 ? "day" : "days"}.`
                  : "Pick a date from today onwards."}
              </p>
            </TabsContent>
          </Tabs>

          <DialogFooter className="gap-2 sm:justify-between">
            {status ? (
              <Button type="button" variant="ghost" onClick={remove} disabled={clearGoal.isPending}>
                Remove target
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={!valid || setGoal.isPending}>
              Save target
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
