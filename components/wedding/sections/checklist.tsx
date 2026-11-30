import { ExternalLink } from "lucide-react";
import { ChecklistSuggestions } from "@/components/wedding/checklist-suggestions";
import { SuggestionPicker } from "@/components/wedding/suggestion-picker";
import { TaskFilterLink } from "@/components/wedding/task-filter-link";
import {
  getChecklistTemplates,
  groupSuggestions,
} from "@/lib/db/checklist-suggestions";
import { EditTaskForm } from "@/components/wedding/edit-forms";
import {
  DeleteTaskButton,
  LockedTaskCheckbox,
  NoticeProvider,
  TaskStatusButton,
  TaskDetailsForm,
  TaskDueDate,
  TaskForm,
} from "@/components/wedding/client-forms";
import { memberName, type WeddingContext } from "@/components/wedding/context";
import {
  formatDate,
  formatMoney,
  parseDate,
} from "@/components/wedding/format";
import { toDateString } from "@/lib/db/shared";
import { Badge, Card, CardTitle, EmptyState } from "@/components/wedding/ui";
import { getBudgetItems, type BudgetItem } from "@/lib/db/budget";
import { listInvites, type Invite } from "@/lib/db/invites";
import {
  OPEN_STATUSES,
  PLANNED_STATUSES,
  getTasks,
  setsTheBudget,
  sortTasksByDueDate,
  type Task,
} from "@/lib/db/tasks";
import { getVendors, type Vendor } from "@/lib/db/vendors";

const FILTERS = [
  { id: "mine", label: "Assigned to me" },
  { id: "open", label: "To do" },
  { id: "overdue", label: "Past due" },
  { id: "planned", label: "Done & booked" },
  { id: "all", label: "Everything" },
] as const;

const STATUS_LABEL: Record<Task["status"], string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
  booked: "Booked",
};

export async function ChecklistSection({
  ctx,
  show,
}: {
  ctx: WeddingContext;
  show?: string;
}) {
  const [tasks, vendorList, budgetItems, pendingInvites, templates] =
    await Promise.all([
      getTasks(ctx.db, ctx.wedding.id),
      getVendors(ctx.db, ctx.wedding.id),
      getBudgetItems(ctx.db, ctx.wedding.id),
      ctx.canEdit ? listInvites(ctx.db, ctx.wedding.id) : Promise.resolve([]),
      ctx.canEdit ? getChecklistTemplates(ctx.db) : Promise.resolve([]),
    ]);
  const suggestionGroups = groupSuggestions(
    templates,
    tasks.map((t) => t.template_id),
    { hasWeddingDate: !!ctx.wedding.wedding_date },
  ).map(({ phase, items }) => ({
    key: phase.key,
    label: phase.label,
    items: items.map((t) => ({
      id: t.id,
      title: t.title,
      category: t.category,
    })),
  }));
  const suggestionCount = suggestionGroups.reduce(
    (n, g) => n + g.items.length,
    0,
  );
  const filter = FILTERS.find((f) => f.id === show)?.id ?? "open";
  const mineCount = tasks.filter((t) => t.assignee_id === ctx.me.id).length;
  const visible = tasks.filter((t) =>
    filter === "mine"
      ? t.assignee_id === ctx.me.id
      : filter === "all"
        ? true
        : filter === "open"
          ? OPEN_STATUSES.includes(t.status)
          : filter === "overdue"
            ? OPEN_STATUSES.includes(t.status) &&
              t.due_date !== null &&
              t.due_date < ctx.today
            : PLANNED_STATUSES.includes(t.status),
  );
  const finished = tasks.filter((t) =>
    PLANNED_STATUSES.includes(t.status),
  ).length;
  // Spec 002 row 7: the summary answers "what do I need to do?", not just a done count.
  const open = tasks.filter((t) => OPEN_STATUSES.includes(t.status));
  const soonEnd = toDateString(
    new Date(parseDate(ctx.today).getTime() + 30 * 86_400_000),
  );
  const pastDue = open.filter(
    (t) => t.due_date !== null && t.due_date < ctx.today,
  ).length;
  const dueSoon = open.filter(
    (t) =>
      t.due_date !== null && t.due_date >= ctx.today && t.due_date <= soonEnd,
  ).length;
  const headline =
    tasks.length === 0
      ? "No to-dos yet"
      : open.length === 0
        ? "Everything is done or booked"
        : dueSoon === 0
          ? "Nothing due in the next 30 days"
          : `${dueSoon} due in the next 30 days`;
  const ordered = sortTasksByDueDate(visible);
  const nextUpId = sortTasksByDueDate(tasks).find((t) =>
    OPEN_STATUSES.includes(t.status),
  )?.id;
  const vendors = new Map(vendorList.map((v) => [v.id, v]));
  const costs = new Map(
    budgetItems.flatMap((b) => (b.task_id ? [[b.task_id, b]] : [])),
  );

  return (
    <NoticeProvider>
      <div className="mt-10 space-y-6">
        <Card>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-base text-[#695b60]">What&apos;s next</p>
              <p className="text-3xl font-semibold">{headline}</p>
              {pastDue > 0 && (
                <TaskFilterLink
                  href="/?section=tasks&show=overdue#task-list"
                  className="mt-1 inline-flex min-h-11 items-center text-lg font-semibold text-[#a4262c] underline underline-offset-4"
                >
                  {pastDue} past due
                </TaskFilterLink>
              )}
            </div>
            <nav aria-label="Filter tasks" className="flex flex-wrap gap-2">
              {FILTERS.map((f) => (
                <TaskFilterLink
                  key={f.id}
                  href={`/?section=tasks&show=${f.id}#task-list`}
                  data-tour={f.id === "mine" ? "filter-mine" : undefined}
                  aria-current={f.id === filter ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-base font-semibold ${
                    f.id === filter
                      ? "bg-[#6f1d37] text-white"
                      : "border border-[#ddcbd1] text-[#6f1d37] hover:bg-[#fbf3f5]"
                  }`}
                >
                  {f.label}
                  {f.id === "mine" && mineCount > 0 && (
                    <span
                      className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-sm ${
                        f.id === filter
                          ? "bg-white/20"
                          : "bg-[#f4e7eb] text-[#6f1d37]"
                      }`}
                    >
                      {mineCount}
                    </span>
                  )}
                </TaskFilterLink>
              ))}
            </nav>
          </div>
          <div className="mt-4 h-3 overflow-hidden rounded-full bg-[#f4e7eb]">
            <div
              className="h-full rounded-full bg-[#6f1d37]"
              style={{
                width: `${tasks.length ? (finished / tasks.length) * 100 : 0}%`,
              }}
            />
          </div>
          {tasks.length > 0 && (
            <p className="mt-2 text-base text-[#695b60]">
              {finished} of {tasks.length} to-dos done or booked
            </p>
          )}
        </Card>

        {ctx.canEdit && suggestionCount > 0 && (
          <details
            open={tasks.length === 0}
            data-tour="suggestions"
            className="group rounded-[1.75rem] border border-[#eadfe2] bg-white p-5 shadow-sm sm:p-7"
          >
            <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-2">
              <span>
                <span className="block text-xl font-bold text-[#35151f]">
                  Browse suggestions
                </span>
                <span className="block text-base text-[#695b60]">
                  {tasks.length === 0
                    ? "No to-dos yet. Pick from what most couples plan, or add your own."
                    : `${suggestionCount} common to-dos you haven't added yet.`}
                </span>
              </span>
              <span className="text-base font-semibold text-[#6f1d37] underline underline-offset-4 group-open:hidden">
                Show
              </span>
              <span className="hidden text-base font-semibold text-[#6f1d37] underline underline-offset-4 group-open:inline">
                Hide
              </span>
            </summary>
            <div className="mt-5">
              <SuggestionPicker
                weddingId={ctx.wedding.id}
                groups={suggestionGroups}
                mode="panel"
              />
            </div>
          </details>
        )}

        {ctx.canEdit && tasks.length > 0 && (
          <ChecklistSuggestions
            weddingId={ctx.wedding.id}
            fresh={finished === 0}
          />
        )}

        {ctx.canEdit && (
          <Card>
            <CardTitle>Add a task</CardTitle>
            <TaskForm weddingId={ctx.wedding.id} />
          </Card>
        )}

        {/* Filter links end in #task-list and jump here on a phone (TaskFilterLink). */}
        <div
          id="task-list"
          className="scroll-mt-24"
          data-tour="task-list"
          data-filter={filter}
        >
          {ordered.length === 0 ? (
            <EmptyState
              title={
                filter === "mine"
                  ? "Nothing's assigned to you yet."
                  : tasks.length === 0
                    ? "Your checklist is empty. Add to-dos above."
                    : filter === "open"
                      ? "Nothing left to do. Nice work!"
                      : "No tasks here yet."
              }
            />
          ) : (
            <Card>
              <CardTitle>
                {filter === "mine"
                  ? "Assigned to you"
                  : filter === "planned"
                    ? "Done and booked"
                    : filter === "overdue"
                      ? "Past-due tasks"
                      : "By due date"}
              </CardTitle>
              {filter !== "planned" && (
                <p className="mt-1 text-base text-[#695b60]">
                  Soonest first. The dates come from your wedding day, and you
                  can change any of them.
                </p>
              )}
              <ul className="mt-3 divide-y divide-[#f0e8ea]">
                {ordered.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    ctx={ctx}
                    nextUp={task.id === nextUpId}
                    vendor={
                      task.vendor_id ? vendors.get(task.vendor_id) : undefined
                    }
                    cost={costs.get(task.id)}
                    pendingInvites={pendingInvites}
                  />
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </NoticeProvider>
  );
}

function TaskRow({
  task,
  ctx,
  nextUp,
  vendor,
  cost,
  pendingInvites,
}: {
  task: Task;
  ctx: WeddingContext;
  nextUp: boolean;
  vendor?: Vendor;
  cost?: BudgetItem;
  pendingInvites: Invite[];
}) {
  const finished = PLANNED_STATUSES.includes(task.status);
  const overdue =
    !finished && task.due_date !== null && task.due_date < ctx.today;
  const totalBudget = setsTheBudget(task);
  const budgetTotal =
    totalBudget && ctx.wedding.budget_total !== null
      ? Number(ctx.wedding.budget_total)
      : undefined;
  const amount = totalBudget
    ? budgetTotal
    : cost
      ? Number(cost.actual ?? cost.estimated)
      : undefined;
  const hasDetails = Boolean(vendor || amount !== undefined || task.notes);
  const canUpdate = ctx.canEdit || task.assignee_id === ctx.me.id;
  const pendingInvite = task.invite_id
    ? pendingInvites.find((i) => i.id === task.invite_id)
    : undefined;
  const assignee =
    memberName(ctx, task.assignee_id) ??
    (pendingInvite
      ? `${pendingInvite.email ?? "Invited"} (not joined yet)`
      : null);

  return (
    <li
      className="flex flex-wrap items-center gap-4 py-3"
      data-tour="task-row"
      data-open={!finished && canUpdate}
      data-assigned={Boolean(task.assignee_id || task.invite_id)}
    >
      {canUpdate ? (
        <TaskStatusButton
          taskId={task.id}
          title={task.title}
          finished={finished}
        />
      ) : (
        <LockedTaskCheckbox
          title={task.title}
          finished={finished}
          reason={
            assignee
              ? `Assigned to ${assignee}. Only they, the couple, or a planner can check it off.`
              : "Not assigned to you. Only the couple or a planner can check it off."
          }
        />
      )}
      <div className="min-w-0 flex-1">
        <p
          className={`text-lg font-semibold ${finished ? "text-[#806c74] line-through" : ""}`}
        >
          {task.title}
        </p>
        {/* A div, not a p: TaskDueDate is a <form>, which can't sit inside a <p> (the
            browser splits the p, and React's hydration fails for the whole page). */}
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-base text-[#695b60]">
          {nextUp && <Badge tone="info">Next up</Badge>}
          {ctx.canEdit ? (
            <TaskDueDate taskId={task.id} dueDate={task.due_date} />
          ) : (
            task.due_date && <span>Due {formatDate(task.due_date)}</span>
          )}
          {overdue && <Badge tone="warn">Overdue</Badge>}
          {task.status !== "todo" && (
            <Badge tone={finished ? "good" : "info"}>
              {STATUS_LABEL[task.status]}
            </Badge>
          )}
          {task.category && <Badge>{task.category}</Badge>}
          <span>
            ·{" "}
            {task.assignee_id === ctx.me.id
              ? "Assigned to you"
              : assignee
                ? `Assigned to ${assignee}`
                : "Unassigned"}
          </span>
        </div>
        {hasDetails && (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-base text-[#4b2734]">
            {vendor && <span className="font-semibold">{vendor.name}</span>}
            {amount !== undefined && (
              <span>
                {totalBudget
                  ? `Total budget ${formatMoney(amount)}`
                  : `· ${formatMoney(amount)}`}
              </span>
            )}
            {vendor?.website && (
              <a
                href={vendor.website}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#6f1d37] underline underline-offset-4"
              >
                · Website
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
            {task.notes && (
              <span className="text-[#695b60]">· {task.notes}</span>
            )}
          </p>
        )}
      </div>
      {ctx.canEdit && (
        <details className="basis-full">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-lg border border-[#ddcbd1] px-3 text-base font-semibold text-[#6f1d37] hover:bg-[#fbf3f5]">
            Edit task
          </summary>
          <div className="basis-full rounded-2xl bg-[#fffaf8] p-4 sm:p-5">
            {/* Keyed on updated_at so a save remounts the form with the saved values.
                React resets a form after its action runs, and a <select>'s defaultValue
                only applies on mount, so without this "Assigned to" fell back to "No one"
                after every save, and the next save would unassign the task. */}
            <EditTaskForm
              key={task.updated_at}
              task={task}
              members={ctx.members}
              pendingInvites={pendingInvites.map((i) => ({
                id: i.id,
                email: i.email,
              }))}
            />
          </div>
        </details>
      )}
      {ctx.canEdit && <DeleteTaskButton taskId={task.id} title={task.title} />}
      {ctx.canEdit && (
        <details className="basis-full pl-15">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-base font-semibold text-[#6f1d37] underline underline-offset-4">
            {finished
              ? hasDetails
                ? "Edit details"
                : "Add details"
              : totalBudget
                ? "Done? Add your total budget"
                : "Done? Add what you chose"}
          </summary>
          <TaskDetailsForm
            taskId={task.id}
            totalBudget={totalBudget}
            submitLabel={finished ? "Save details" : "Save and mark done"}
            defaults={{
              name: vendor?.name,
              cost: amount,
              link: vendor?.website ?? undefined,
              notes: task.notes ?? undefined,
            }}
          />
        </details>
      )}
    </li>
  );
}
