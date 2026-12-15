"use client";

import { Handle, NodeToolbar, Position, type Node, type NodeProps } from "@xyflow/react";

export type ModuleNodeData = {
  moduleId: string;
  name: string;
  fileCount: number;
  description: string;
  files: string[];
  active: boolean;
  dimmed: boolean;
  open: boolean;
  onToggle: () => void;
  onOpenFile: (path: string) => void;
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
        className={`flex h-full w-full cursor-pointer flex-col justify-center rounded-xl border bg-surface px-3.5 ${
          data.active ? "tour-node-glow border-accent bg-raised" : "border-border"
        } ${data.dimmed ? "opacity-55" : "opacity-100"}`}
      >
        <div className="truncate text-sm font-medium text-text">{data.name}</div>
        <div className="mt-0.5 font-mono text-[10px] text-muted">
          {data.fileCount} {data.fileCount === 1 ? "file" : "files"}
        </div>
      </div>

      <Handle type="target" position={Position.Left} isConnectable={false} style={HANDLE_STYLE} />
      <Handle type="source" position={Position.Right} isConnectable={false} style={HANDLE_STYLE} />

      <NodeToolbar isVisible={data.open} position={Position.Bottom} offset={10}>
        <div className="nodrag nopan nowheel w-64 rounded-xl border border-border bg-raised p-3 shadow-lift">
          <p className="text-xs leading-relaxed text-muted">{data.description}</p>
          <ul className="mt-2 flex max-h-44 flex-col gap-0.5 overflow-y-auto border-t border-border/60 pt-2">
            {data.files.length === 0 ? (
              <li className="text-[11px] text-muted">No files listed.</li>
            ) : (
              data.files.map((path) => (
                <li key={path}>
                  <button
                    type="button"
                    onClick={() => data.onOpenFile(path)}
                    title={path}
                    className="w-full truncate rounded px-1 py-0.5 text-left font-mono text-[11px] text-text hover:bg-surface hover:text-accent"
                  >
                    {path}
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      </NodeToolbar>
    </>
  );
}
