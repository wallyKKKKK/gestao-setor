"use client";
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaskItem = void 0;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const lucide_react_1 = require("lucide-react");
const task_occurrence_notice_1 = require("@/app/components/task-occurrence-notice");
const api_1 = require("@/lib/api");
const margin_flow_task_1 = require("@/lib/margin-flow-task");
const permissions_1 = require("@/lib/permissions");
const task_priority_1 = require("@/lib/task-priority");
const task_card_tone_1 = require("@/lib/task-card-tone");
const task_recurrence_1 = require("@/lib/task-recurrence");
exports.TaskItem = (0, react_1.memo)(({ task, profiles, hasTradeNotes, onUpdate, onEdit, userRole, currentUser, onView, onToggle, onDelete, canDelete, allowAdvance, onScheduleOverride, onWorkflowChange }) => {
    const [expanded, setExpanded] = (0, react_1.useState)(false);
    const [feedbackOffset, setFeedbackOffset] = (0, react_1.useState)(0);
    const [isDragging, setIsDragging] = (0, react_1.useState)(false);
    const [optimisticSubtasks, setOptimisticSubtasks] = (0, react_1.useState)(null);
    const dragStartX = (0, react_1.useRef)(null);
    const cardRef = (0, react_1.useRef)(null);
    const offsetRef = (0, react_1.useRef)(0);
    const wheelOffset = (0, react_1.useRef)(0);
    const wheelCommitTimeout = (0, react_1.useRef)(null);
    const suppressNextClick = (0, react_1.useRef)(false);
    const isOwner = task.assigned_to === currentUser?.id;
    const canManage = userRole === "admin" || userRole === "gerente" || isOwner;
    const subtasks = optimisticSubtasks?.source === task.subtasks && optimisticSubtasks?.isDoneToday === task.isDoneToday
        ? optimisticSubtasks.subtasks
        : task.subtasks ?? [];
    const subDone = subtasks.filter((s) => s.done).length;
    const subTotal = subtasks.length;
    const subtaskProgressPercent = subTotal > 0 ? Math.round((subDone / subTotal) * 100) : 0;
    const isLate = task.lastOcc < (0, task_recurrence_1.getTodayStr)() && !task.isDoneToday && task.lastOcc !== "1970-01-01";
    const isAdvanced = task.schedule_override_type === "advanced";
    const isPostponed = task.schedule_override_type === "postponed";
    const hasScheduleOverride = isAdvanced || isPostponed;
    const isScheduledToday = task.lastOcc === (0, task_recurrence_1.getTodayStr)();
    const canAdvance = allowAdvance && !isScheduledToday;
    const cardTone = (0, task_card_tone_1.getTaskCardTone)(task, (0, task_recurrence_1.getTodayStr)());
    const previousIncompleteOccurrence = isScheduledToday && !task.isDoneToday ? task.previousIncompleteOccurrence : null;
    const assignedProfile = profiles.find((p) => p.id === task.assigned_to);
    const assignedFirstName = assignedProfile?.full_name?.split(" ")[0] || "Sem dono";
    const scheduleDisplayLabel = (0, task_recurrence_1.getScheduleDisplayLabel)(task);
    const parsedMarginFlow = task.category === margin_flow_task_1.MARGIN_FLOW_CATEGORY
        ? (0, margin_flow_task_1.parseMarginFlowTaskNotes)(task.notes)
        : { data: null, cleanNotes: task.notes || "" };
    const marginFlowData = parsedMarginFlow.data;
    const displayNotes = parsedMarginFlow.cleanNotes;
    const scheduleLabel = isLate
        ? `DESDE ${(0, task_recurrence_1.formatToBR)(task.lastOcc)}`
        : isAdvanced
            ? "ADIANTADA PARA HOJE"
            : isPostponed
                ? `ADIADA: ${task.nextOcc}`
                : isScheduledToday
                    ? "Hoje"
                    : scheduleDisplayLabel;
    const swipeDistance = 90;
    const dragAction = feedbackOffset <= -swipeDistance ? "advance" : feedbackOffset >= swipeDistance ? "postpone" : null;
    const manageTaskDeniedMessage = (0, permissions_1.getPermissionDeniedMessage)("alterar esta tarefa", "managerOrAdmin")
        + " O responsavel pela tarefa tambem pode concluir ou editar checklist.";
    const deleteTaskDeniedMessage = (0, permissions_1.getPermissionDeniedMessage)("excluir tarefas", "managerOrAdmin");
    const workflowStatus = task.isDoneToday ? "concluida" : task.workflow_status || "pendente";
    const isInProgress = workflowStatus === "em_andamento";
    const workflowStartedProfile = task.workflow_started_by ? profiles.find((p) => p.id === task.workflow_started_by) : null;
    const workflowName = task.workflow_started_by_name || workflowStartedProfile?.full_name || "";
    const workflowFirstName = workflowName.split(" ")[0] || assignedFirstName;
    const canPauseWorkflow = !isInProgress || !task.workflow_started_by || task.workflow_started_by === currentUser?.id;
    const pauseDeniedMessage = `Somente ${workflowFirstName} pode pausar esta tarefa.`;
    const subtaskButtonTone = previousIncompleteOccurrence
        ? "text-amber-800 dark:text-amber-200"
        : task.isDoneToday
            ? "text-green-800 dark:text-green-200"
            : isInProgress
                ? "text-blue-900 dark:text-blue-200"
                : isLate
                    ? "text-red-800 dark:text-red-200"
                    : isAdvanced
                        ? "text-orange-900 dark:text-orange-200"
                        : isPostponed
                            ? "text-slate-800"
                            : "text-slate-600";
    const workflowBadgeClassName = workflowStatus === "em_andamento"
        ? "text-blue-900 dark:text-blue-200"
        : workflowStatus === "bloqueada"
            ? "text-amber-900 dark:text-amber-200"
            : workflowStatus === "concluida"
                ? "text-emerald-900"
                : "text-slate-700";
    const workflowLabel = workflowStatus === "em_andamento"
        ? `Em andamento por ${workflowFirstName}`
        : workflowStatus === "bloqueada"
            ? "Bloqueada"
            : workflowStatus === "concluida"
                ? "Concluida"
                : "Pendente";
    const changeWorkflow = (status) => {
        if (!canManage) {
            void recordBlockedTaskAttempt("Alterar status da tarefa");
            alert(manageTaskDeniedMessage);
            return;
        }
        if (status === "pendente" && isInProgress && !canPauseWorkflow) {
            void recordBlockedTaskAttempt("Pausar tarefa iniciada por outro usuario");
            alert(pauseDeniedMessage);
            return;
        }
        let blockedReason = null;
        if (status === "bloqueada") {
            const reason = window.prompt("Qual o motivo do bloqueio?", task.workflow_blocked_reason || "");
            if (reason === null)
                return;
            blockedReason = reason.trim() || null;
        }
        onWorkflowChange(task, status, blockedReason);
    };
    const recordBlockedTaskAttempt = async (action) => {
        if (!currentUser)
            return;
        const profile = profiles.find((item) => item.id === currentUser.id);
        await (0, api_1.addAuditLog)({
            actorId: currentUser.id,
            actorName: profile?.full_name || currentUser.email || "Usuario",
            action: "permission_blocked",
            entityType: "task",
            entityId: task.id,
            entityTitle: task.title,
            sector: task.sector,
            details: `${action}. ${manageTaskDeniedMessage}`,
        }).catch((error) => console.error("Erro ao registrar bloqueio de permissao:", error));
    };
    const setVisualOffset = (offset) => {
        offsetRef.current = offset;
        if (cardRef.current) {
            cardRef.current.style.transform = `translate3d(${offset}px, 0, 0)`;
        }
    };
    const resetVisualOffset = () => {
        offsetRef.current = 0;
        if (cardRef.current) {
            cardRef.current.style.transform = "";
        }
    };
    const beginDrag = (event) => {
        if (!canManage || task.isDoneToday)
            return;
        const target = event.target;
        if (target.closest("button,input,textarea,select,a"))
            return;
        dragStartX.current = event.clientX;
        suppressNextClick.current = false;
        setIsDragging(true);
        setFeedbackOffset(0);
        event.currentTarget.setPointerCapture(event.pointerId);
    };
    const moveDrag = (event) => {
        if (dragStartX.current === null)
            return;
        const offset = Math.max(canAdvance ? -140 : 0, Math.min(140, event.clientX - dragStartX.current));
        if (Math.abs(offset) > 8)
            suppressNextClick.current = true;
        setVisualOffset(offset);
        if (Math.abs(offset) <= 8 ||
            Math.abs(offsetRef.current - feedbackOffset) > 28 ||
            (offset <= -swipeDistance && feedbackOffset > -swipeDistance) ||
            (offset >= swipeDistance && feedbackOffset < swipeDistance)) {
            setFeedbackOffset(offset);
        }
    };
    const finishDrag = (event) => {
        if (dragStartX.current === null)
            return;
        const currentOffset = offsetRef.current;
        const action = currentOffset <= -swipeDistance ? "advance" : currentOffset >= swipeDistance ? "postpone" : null;
        dragStartX.current = null;
        setIsDragging(false);
        setFeedbackOffset(0);
        resetVisualOffset();
        event.currentTarget.releasePointerCapture(event.pointerId);
        if (action && (action !== "advance" || canAdvance))
            onScheduleOverride(task, action);
    };
    const cancelDrag = () => {
        dragStartX.current = null;
        setIsDragging(false);
        setFeedbackOffset(0);
        resetVisualOffset();
    };
    const commitWheelDrag = () => {
        const action = wheelOffset.current <= -swipeDistance ? "advance" : wheelOffset.current >= swipeDistance ? "postpone" : null;
        wheelOffset.current = 0;
        setIsDragging(false);
        setFeedbackOffset(0);
        resetVisualOffset();
        if (action && (action !== "advance" || canAdvance))
            onScheduleOverride(task, action);
    };
    const handleWheelDrag = (event) => {
        if (!canManage || task.isDoneToday)
            return;
        if (Math.abs(event.deltaX) <= Math.abs(event.deltaY))
            return;
        const nextOffset = Math.max(canAdvance ? -140 : 0, Math.min(140, wheelOffset.current - event.deltaX));
        if (!canAdvance && nextOffset === 0 && wheelOffset.current === 0)
            return;
        event.preventDefault();
        wheelOffset.current = nextOffset;
        suppressNextClick.current = true;
        setIsDragging(true);
        setFeedbackOffset(nextOffset);
        setVisualOffset(nextOffset);
        if (wheelCommitTimeout.current)
            clearTimeout(wheelCommitTimeout.current);
        wheelCommitTimeout.current = setTimeout(commitWheelDrag, 180);
    };
    const viewTask = (event) => {
        event?.stopPropagation();
        suppressNextClick.current = false;
        onView(task);
    };
    const toggleSubtask = async (index) => {
        if (!canManage) {
            await recordBlockedTaskAttempt("Alterar checklist");
            return alert(manageTaskDeniedMessage);
        }
        const newSubtasks = subtasks.map((subtask, subtaskIndex) => (subtaskIndex === index ? { ...subtask, done: !subtask.done } : { ...subtask }));
        const allDone = newSubtasks.length > 0 && newSubtasks.every((s) => s.done);
        const todayStr = (0, task_recurrence_1.getTodayStr)();
        setOptimisticSubtasks({ source: task.subtasks, isDoneToday: task.isDoneToday, subtasks: newSubtasks });
        try {
            if (allDone && !task.isDoneToday) {
                if (!currentUser) {
                    setOptimisticSubtasks(null);
                    return alert("Acao bloqueada: usuario nao identificado. Entre novamente no sistema.");
                }
                const profile = profiles.find((p) => p.id === currentUser?.id);
                void (0, api_1.addTaskHistory)({
                    taskId: task.id,
                    taskTitle: task.title,
                    userName: profile?.full_name || currentUser?.email || "Usuario",
                    userId: currentUser.id,
                    category: task.category,
                    sector: task.sector,
                }).catch((error) => console.error("Erro ao registrar historico da tarefa:", error));
            }
            if (allDone || task.isDoneToday) {
                await (0, api_1.updateTaskCompletion)(task.id, allDone ? todayStr : null, newSubtasks, Boolean(task.is_one_off && allDone));
            }
            else {
                await (0, api_1.updateTaskSubtasks)(task.id, newSubtasks);
            }
            if (currentUser) {
                const profile = profiles.find((p) => p.id === currentUser.id);
                void (0, api_1.addAuditLog)({
                    actorId: currentUser.id,
                    actorName: profile?.full_name || currentUser.email || "Usuario",
                    action: allDone ? "task_completed" : "subtask_updated",
                    entityType: "task",
                    entityId: task.id,
                    entityTitle: task.title,
                    sector: task.sector,
                    details: `Checklist: ${newSubtasks.filter((sub) => sub.done).length}/${newSubtasks.length}`,
                }).catch((error) => console.error("Erro ao registrar auditoria:", error));
            }
            onUpdate();
        }
        catch (error) {
            setOptimisticSubtasks(null);
            const message = error instanceof Error ? error.message : "Erro desconhecido";
            alert(`Erro ao atualizar subtarefa: ${message}`);
        }
    };
    return ((0, jsx_runtime_1.jsxs)("div", { className: "relative mb-2", children: [isDragging && Math.abs(feedbackOffset) > 8 && ((0, jsx_runtime_1.jsx)("div", { className: `pointer-events-none absolute inset-0 z-0 rounded-[32px] border-2 ${feedbackOffset < 0 ? "border-orange-400 bg-orange-100" : "border-slate-500 bg-slate-300"}`, children: (0, jsx_runtime_1.jsx)("div", { style: { width: `${Math.max(72, Math.min(170, Math.abs(feedbackOffset)))}px` }, className: `absolute inset-y-0 flex items-center justify-center px-2 ${feedbackOffset < 0 ? "right-0 text-orange-800" : "left-0 text-slate-700"}`, children: (0, jsx_runtime_1.jsx)("span", { className: "rounded-full bg-white/80 px-2.5 py-1 text-[8px] font-black uppercase tracking-widest shadow-sm", children: feedbackOffset < 0 ? "Adiantar" : "Adiar" }) }) })), (0, jsx_runtime_1.jsxs)("div", { ref: cardRef, "data-task-card": true, "data-task-tone": cardTone, onPointerDown: beginDrag, onPointerMove: moveDrag, onPointerUp: finishDrag, onPointerCancel: cancelDrag, onWheel: handleWheelDrag, className: `relative z-10 flex flex-col overflow-hidden rounded-[32px] group touch-pan-y
        will-change-transform
        ${isDragging ? "transition-none cursor-grabbing" : "transition-all duration-200"}
        ${dragAction === "advance" ? "ring-4 ring-orange-400" : dragAction === "postpone" ? "ring-4 ring-slate-500" : ""}
        ${task_card_tone_1.taskCardSurfaceClass} ${task_card_tone_1.taskCardToneClasses[cardTone]}`, children: [previousIncompleteOccurrence && ((0, jsx_runtime_1.jsx)(task_occurrence_notice_1.TaskOccurrenceNotice, { date: previousIncompleteOccurrence })), subTotal > 0 && ((0, jsx_runtime_1.jsx)("div", { "aria-hidden": "true", className: `pointer-events-none absolute inset-y-0 left-0 z-0 transition-all duration-500 ease-out ${task_card_tone_1.taskCompletedBackgroundClass}`, style: { width: `${subtaskProgressPercent}%` } })), hasTradeNotes && task.category === "Trade" && ((0, jsx_runtime_1.jsxs)("button", { type: "button", onPointerDown: (event) => event.stopPropagation(), onClick: (event) => {
                            event.stopPropagation();
                            onView(task);
                        }, className: "absolute -right-3 -top-3 z-20 flex h-9 min-w-9 items-center justify-center gap-1 rounded-full border-2 border-white bg-blue-600 px-2.5 text-white shadow-[0_6px_14px_rgba(37,99,235,0.35)]", title: "Tem notas de Trade", "aria-label": "Abrir notas de Trade", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.MessageSquare, { size: 15, strokeWidth: 3 }), (0, jsx_runtime_1.jsx)("span", { className: "hidden sm:inline text-[8px] font-black uppercase tracking-widest", children: "Nota" })] })), (0, jsx_runtime_1.jsxs)("div", { className: "relative z-10 flex flex-wrap items-center gap-3 p-4 sm:min-h-[128px] sm:flex-nowrap sm:gap-6 sm:p-6", children: [(0, jsx_runtime_1.jsx)("div", { className: "flex shrink-0 flex-col items-center justify-center gap-2 self-stretch sm:w-[82px]", children: (0, jsx_runtime_1.jsx)("button", { type: "button", "aria-disabled": !canManage, title: canManage ? (task.isDoneToday ? "Reabrir tarefa" : "Concluir tarefa") : manageTaskDeniedMessage, onClick: () => {
                                        if (canManage) {
                                            onToggle(task);
                                            return;
                                        }
                                        void recordBlockedTaskAttempt("Concluir tarefa");
                                        alert(manageTaskDeniedMessage);
                                    }, className: `w-10 h-10 sm:w-12 sm:h-12 rounded-full border-4 flex items-center justify-center transition-all ${canManage ? "" : "cursor-not-allowed opacity-50"}
              ${task.isDoneToday ? "bg-green-600 border-green-700 text-white" : "bg-[white] border-[var(--color-slate-200)] text-transparent hover:border-blue-500 dark:bg-transparent dark:border-[var(--app-border-strong)] dark:hover:border-blue-400"}`, children: (0, jsx_runtime_1.jsx)(lucide_react_1.Check, { size: 22, className: "sm:w-[26px] sm:h-[26px]", strokeWidth: 4 }) }) }), (0, jsx_runtime_1.jsxs)("div", { className: "flex-1 min-w-[180px] flex flex-col justify-between self-stretch sm:min-h-[80px]", children: [(0, jsx_runtime_1.jsxs)("div", { role: "button", tabIndex: 0, className: `cursor-pointer select-none group/title ${previousIncompleteOccurrence ? "pr-8" : ""}`, onPointerDown: (event) => event.stopPropagation(), onClick: () => viewTask(), onKeyDown: (event) => {
                                            if (event.key === "Enter" || event.key === " ") {
                                                event.preventDefault();
                                                onView(task);
                                            }
                                        }, children: [(0, jsx_runtime_1.jsx)("h3", { className: `text-xl font-black uppercase tracking-tight leading-tight transition-colors
              ${task.isDoneToday ? "text-green-900 dark:text-green-100" : "text-slate-900"}`, children: task.title }), (0, jsx_runtime_1.jsx)("p", { className: `text-[10px] font-bold text-slate-600 italic line-clamp-1 mt-1 max-w-[720px] min-h-[14px]
              ${task.isDoneToday ? "text-green-800 dark:text-green-200" : ""}
              ${displayNotes ? "" : "invisible"}`, children: displayNotes || "Sem descrição" })] }), (0, jsx_runtime_1.jsxs)("div", { className: "task-card-metadata mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-semibold leading-relaxed", children: [(0, jsx_runtime_1.jsx)("span", { className: "inline-flex max-w-[150px] items-center text-slate-800", children: (0, jsx_runtime_1.jsx)("span", { className: "truncate", children: assignedFirstName }) }), (0, jsx_runtime_1.jsx)("span", { className: "inline-flex items-center text-blue-900 dark:text-blue-200", children: task.category }), (0, jsx_runtime_1.jsxs)("span", { className: `inline-flex items-center gap-1 ${task.priority === 'alta' ? 'text-red-900' : task.priority === 'baixa' ? 'text-slate-700' : 'text-blue-900 dark:text-blue-200'}`, children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Flag, { size: 11, strokeWidth: 2.5 }), (0, task_priority_1.taskPriorityLabel)(task.priority)] }), (0, jsx_runtime_1.jsx)("span", { title: task.workflow_blocked_reason || workflowLabel, className: `inline-flex max-w-[210px] items-center ${workflowBadgeClassName}`, children: (0, jsx_runtime_1.jsx)("span", { className: "truncate", children: workflowLabel }) }), marginFlowData && ((0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsx)("span", { className: "inline-flex max-w-[240px] items-center text-slate-700", children: (0, jsx_runtime_1.jsx)("span", { className: "truncate", children: marginFlowData.category }) }), (0, jsx_runtime_1.jsxs)("span", { className: "inline-flex items-center text-emerald-900", children: ["Margem: ", (0, margin_flow_task_1.formatMarginPercent)(marginFlowData.marginPercent)] }), (0, jsx_runtime_1.jsxs)("span", { className: "inline-flex items-center text-indigo-800 dark:text-indigo-200", children: ["Markup: ", (0, margin_flow_task_1.formatMarginPercent)(marginFlowData.markupPercent)] })] })), hasScheduleOverride && ((0, jsx_runtime_1.jsx)("span", { className: `inline-flex items-center ${isAdvanced ? "text-orange-900" : "text-slate-700"}`, children: isAdvanced ? "Adiantada" : "Adiada" })), (0, jsx_runtime_1.jsx)("span", { title: scheduleLabel, className: `inline-flex max-w-[220px] items-center
              ${task.isDoneToday ? "text-green-900 dark:text-green-200" : isLate ? "text-red-900" : "text-slate-700"}`, children: (0, jsx_runtime_1.jsx)("span", { className: "truncate", children: scheduleLabel }) })] })] }), (0, jsx_runtime_1.jsx)("div", { className: "w-full sm:w-auto flex-shrink-0 flex items-center justify-end gap-3", children: subTotal > 0 && ((0, jsx_runtime_1.jsxs)("button", { type: "button", className: `task-subtask-relief flex items-center gap-3 px-4 py-2 rounded-2xl border-2 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current
                ${subtaskButtonTone} ${expanded ? "ring-1 ring-current" : ""}`, onPointerDown: (event) => event.stopPropagation(), onClick: (event) => {
                                        event.stopPropagation();
                                        setExpanded((current) => !current);
                                    }, "aria-expanded": expanded, "aria-label": `${expanded ? "Ocultar" : "Mostrar"} subtarefas`, children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-2", children: [(0, jsx_runtime_1.jsx)("div", { className: "w-12 sm:w-16 h-1.5 rounded-full overflow-hidden bg-current/15", children: (0, jsx_runtime_1.jsx)("div", { className: "bg-current h-full transition-all duration-500", style: { width: `${(subDone / subTotal) * 100}%` } }) }), (0, jsx_runtime_1.jsxs)("span", { className: "text-[10px] font-black whitespace-nowrap", children: [subDone, "/", subTotal] })] }), (0, jsx_runtime_1.jsx)(lucide_react_1.ChevronDown, { size: 18, className: `transition-transform duration-300 ${expanded ? "rotate-180" : ""}` })] })) }), (0, jsx_runtime_1.jsxs)("div", { className: "flex flex-col items-center gap-2 border-l-2 border-slate-100 pl-3 opacity-100 transition-opacity sm:pl-4 sm:opacity-0 group-hover:opacity-100", children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-1", children: [hasScheduleOverride && ((0, jsx_runtime_1.jsx)("button", { type: "button", onClick: (e) => {
                                                    e.stopPropagation();
                                                    if (!canManage) {
                                                        void recordBlockedTaskAttempt("Restaurar agenda original");
                                                        alert(manageTaskDeniedMessage);
                                                        return;
                                                    }
                                                    onScheduleOverride(task, "clear");
                                                }, className: `p-2 transition-all ${canManage ? "text-slate-300 hover:text-slate-900" : "cursor-not-allowed text-slate-200 opacity-50"}`, title: canManage ? "Restaurar agenda original" : manageTaskDeniedMessage, "aria-label": "Restaurar agenda original", "aria-disabled": !canManage, children: (0, jsx_runtime_1.jsx)(lucide_react_1.RotateCcw, { size: 18 }) })), (0, jsx_runtime_1.jsx)("button", { type: "button", onClick: (e) => {
                                                    e.stopPropagation();
                                                    if (!canManage) {
                                                        void recordBlockedTaskAttempt("Editar tarefa");
                                                        alert(manageTaskDeniedMessage);
                                                        return;
                                                    }
                                                    onEdit(task);
                                                }, className: `p-2 transition-all ${canManage ? "text-slate-300 hover:text-blue-600" : "cursor-not-allowed text-slate-200 opacity-50"}`, title: canManage ? "Editar tarefa" : manageTaskDeniedMessage, "aria-disabled": !canManage, children: (0, jsx_runtime_1.jsx)(lucide_react_1.Edit3, { size: 20 }) }), (0, jsx_runtime_1.jsx)("button", { type: "button", onClick: (e) => {
                                                    e.stopPropagation();
                                                    if (!canDelete) {
                                                        void recordBlockedTaskAttempt("Excluir tarefa");
                                                        alert(deleteTaskDeniedMessage);
                                                        return;
                                                    }
                                                    onDelete(task.id);
                                                }, className: `p-2 transition-all ${canDelete ? "text-slate-200 hover:text-red-600" : "cursor-not-allowed text-slate-200 opacity-50"}`, title: canDelete ? "Excluir tarefa" : deleteTaskDeniedMessage, "aria-disabled": !canDelete, children: (0, jsx_runtime_1.jsx)(lucide_react_1.Trash2, { size: 20 }) })] }), canManage && !task.isDoneToday && ((0, jsx_runtime_1.jsxs)("button", { type: "button", onPointerDown: (event) => event.stopPropagation(), onClick: (event) => {
                                            event.stopPropagation();
                                            changeWorkflow(workflowStatus === "em_andamento" ? "pendente" : "em_andamento");
                                        }, className: `inline-flex items-center justify-center gap-1 text-[9px] font-black uppercase tracking-widest transition ${workflowStatus === "em_andamento" && !canPauseWorkflow ? "cursor-not-allowed text-slate-200 hover:text-slate-300" : "text-slate-300 hover:text-blue-600"}`, title: workflowStatus === "em_andamento" ? (canPauseWorkflow ? "Pausar andamento" : pauseDeniedMessage) : "Marcar em andamento", children: [workflowStatus === "em_andamento" ? (0, jsx_runtime_1.jsx)(lucide_react_1.PauseCircle, { size: 12, strokeWidth: 3 }) : (0, jsx_runtime_1.jsx)(lucide_react_1.Play, { size: 12, strokeWidth: 3 }), workflowStatus === "em_andamento" ? "Pausar" : "Iniciar"] }))] })] }), expanded && subTotal > 0 && ((0, jsx_runtime_1.jsxs)("div", { className: "relative z-10 px-4 sm:px-10 pb-6 space-y-2 animate-in slide-in-from-top-3 duration-300", children: [(0, jsx_runtime_1.jsx)("div", { className: "h-[2px] bg-slate-100 mb-4 w-full" }), (0, jsx_runtime_1.jsx)("div", { className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3", children: subtasks.map((sub, index) => ((0, jsx_runtime_1.jsxs)("div", { onPointerDown: (event) => event.stopPropagation(), onClick: (event) => {
                                        event.stopPropagation();
                                        void toggleSubtask(index);
                                    }, className: `flex items-center gap-3 p-3 rounded-2xl border-2 transition-all cursor-pointer
                  ${sub.done ? "bg-green-50/50 border-green-200 text-green-700 opacity-60" : "bg-slate-50 border-slate-100 text-slate-700 hover:border-blue-400"}
                `, children: [(0, jsx_runtime_1.jsx)("div", { className: `w-5 h-5 rounded-lg border-2 flex items-center justify-center transition-all
                  ${sub.done ? "bg-green-500 border-green-500 text-white" : "bg-white border-slate-300"}`, children: sub.done && (0, jsx_runtime_1.jsx)(lucide_react_1.Check, { size: 12, strokeWidth: 4 }) }), (0, jsx_runtime_1.jsx)("span", { className: `text-[10px] font-black uppercase ${sub.done ? "line-through opacity-50" : ""}`, children: sub.title })] }, index))) })] }))] })] }));
});
exports.TaskItem.displayName = "TaskItem";
