"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";

export type ModuleNodeData = {
  moduleId: string;
  name: string;
  fileCount: number;
  active: boolean;
  open: boolean;
  onToggle: () => void;
};

export type ModuleFlowNode = Node<ModuleNodeData, "module">;

const HANDLE_STYLE = { opacity: 0, width: 1, height: 1, minWidth: 0, minHeight: 0, border: 0, background: "transparent" };

export function ModuleNode({ data }: NodeProps<ModuleFlowNode>) {
  return (
    <>
      <div
        role="button"
        tabIndex={0}
        aria-label={`${data.name} module`}
        aria-expanded={data.open}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          data.onToggle();
        }}
        data-module={data.moduleId}
        data-active={data.active ? "true" : "false"}
        className="relative flex h-full w-full cursor-pointer flex-col justify-center rounded-xl bg-surface px-3.5 shadow-[inset_0_0_0_1px_var(--color-border)]"
      >
        <div className={`truncate text-sm font-medium ${data.active ? "text-text" : "text-muted"}`}>{data.name}</div>
        <div className="mt-0.5 truncate font-mono text-xs text-tertiary">
          {data.fileCount} {data.fileCount === 1 ? "file" : "files"}
        </div>
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-xl ring-2 ring-inset ring-accent transition-opacity duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{ opacity: data.active ? 1 : 0 }}
        />
      </div>

      <Handle type="target" position={Position.Left} isConnectable={false} style={HANDLE_STYLE} />
      <Handle type="source" position={Position.Right} isConnectable={false} style={HANDLE_STYLE} />
    </>
  );
}
