"use client";
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaskOccurrenceNotice = TaskOccurrenceNotice;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const react_dom_1 = require("react-dom");
const task_recurrence_1 = require("@/lib/task-recurrence");
function TaskOccurrenceNotice({ date }) {
    const id = (0, react_1.useId)();
    const buttonRef = (0, react_1.useRef)(null);
    const [visible, setVisible] = (0, react_1.useState)(false);
    const [position, setPosition] = (0, react_1.useState)({ top: 0, left: 0, transform: "" });
    const show = () => {
        const rect = buttonRef.current?.getBoundingClientRect();
        if (!rect)
            return;
        const card = buttonRef.current?.closest("[data-task-card]")?.getBoundingClientRect() || rect;
        const width = Math.min(272, window.innerWidth - 24);
        const above = card.top >= 108;
        const fitsRight = card.right + 10 + width <= window.innerWidth - 12;
        setPosition({
            top: fitsRight ? Math.max(12, Math.min(rect.top, window.innerHeight - 108)) : above ? card.top - 8 : card.bottom + 8,
            left: fitsRight ? card.right + 10 : Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)),
            transform: !fitsRight && above ? "translateY(-100%)" : "",
        });
        setVisible(true);
    };
    (0, react_1.useEffect)(() => {
        if (!visible)
            return;
        const dismiss = () => setVisible(false);
        const onPointerDown = (event) => {
            if (!buttonRef.current?.contains(event.target))
                dismiss();
        };
        const onKeyDown = (event) => {
            if (event.key === "Escape")
                dismiss();
        };
        document.addEventListener("pointerdown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        window.addEventListener("scroll", dismiss, true);
        window.addEventListener("resize", dismiss);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("scroll", dismiss, true);
            window.removeEventListener("resize", dismiss);
        };
    }, [visible]);
    return ((0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsx)("button", { ref: buttonRef, type: "button", "aria-label": "Ver pend\u00EAncia da ocorr\u00EAncia anterior", "aria-expanded": visible, "aria-describedby": visible ? id : undefined, onPointerDown: (event) => event.stopPropagation(), onPointerEnter: (event) => { if (event.pointerType === "mouse")
                    show(); }, onPointerLeave: () => { if (document.activeElement !== buttonRef.current)
                    setVisible(false); }, onFocus: (event) => { if (event.currentTarget.matches(":focus-visible"))
                    show(); }, onBlur: () => setVisible(false), onClick: (event) => {
                    event.stopPropagation();
                    show();
                }, className: "absolute right-2 top-2 z-30 flex h-8 w-8 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600", children: (0, jsx_runtime_1.jsx)("span", { "aria-hidden": "true", className: "h-2.5 w-2.5 rounded-full bg-amber-500 ring-4 ring-amber-100" }) }), visible && (0, react_dom_1.createPortal)((0, jsx_runtime_1.jsxs)("div", { id: id, role: "tooltip", className: "pointer-events-none fixed z-[1000] w-[272px] max-w-[calc(100vw-24px)] rounded-lg border border-amber-200 bg-white p-3 text-left text-slate-700 shadow-lg", style: position, children: [(0, jsx_runtime_1.jsx)("p", { className: "text-xs font-bold text-amber-800", children: "Pend\u00EAncia anterior" }), (0, jsx_runtime_1.jsxs)("p", { className: "mt-1 text-xs leading-relaxed", children: ["\u00DAltima ocorr\u00EAncia n\u00E3o conclu\u00EDda: ", (0, task_recurrence_1.formatToBR)(date)] })] }), document.body)] }));
}
