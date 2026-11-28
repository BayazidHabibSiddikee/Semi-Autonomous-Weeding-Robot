import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpToLine,
  Check,
  CheckCircle2,
  FastForward,
  GripVertical,
  ListOrdered,
  LogIn,
  LogOut,
  Play,
  RotateCcw,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { CropFieldId } from '../game/types';

export type FieldQueueStatus = 'active' | 'pending' | 'completed';

export interface FieldNoteEntry {
  text: string;
  updatedAt: string;
}

export type FieldNotesMap = Partial<Record<CropFieldId, FieldNoteEntry>>;

export interface FieldMissionQueueItem {
  fieldId: CropFieldId;
  fieldCode: string;
  name: string;
  shortName: string;
  cropClass: string;
  rowSpacingCm: number;
  estDurationSec: number;
  weedPressure: 'Low' | 'Moderate' | 'High';
  status: FieldQueueStatus;
}

export interface FieldMissionQueuePanelProps {
  queue: FieldMissionQueueItem[];
  activeCoveragePct: number;
  activePhase: string;
  estopActive: boolean;
  isFaulted: boolean;
  fieldNotes: FieldNotesMap;
  cloudSyncUser?: { displayName: string | null; email: string | null } | null;
  cloudSyncBusy?: boolean;
  onSignInCloudSync?: () => void;
  onSignOutCloudSync?: () => void;
  onSaveFieldNote: (fieldId: CropFieldId, text: string) => void;
  onDeleteFieldNote: (fieldId: CropFieldId) => void;
  onMovePendingField: (fieldId: CropFieldId, delta: -1 | 1) => void;
  onPromotePendingToNext: (fieldId: CropFieldId) => void;
  onReorderPendingFields: (sourceFieldId: CropFieldId, targetFieldId: CropFieldId) => void;
  onDispatchNextField: () => void;
  onResetQueue: () => void;
}

const MAX_NOTE_LENGTH = 240;

function formatMinSec(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}m ${String(r).padStart(2, '0')}s`;
}

export const FieldMissionQueuePanel: React.FC<FieldMissionQueuePanelProps> = ({
  queue,
  activeCoveragePct,
  activePhase,
  estopActive,
  isFaulted,
  fieldNotes,
  cloudSyncUser = null,
  cloudSyncBusy = false,
  onSignInCloudSync,
  onSignOutCloudSync,
  onSaveFieldNote,
  onDeleteFieldNote,
  onMovePendingField,
  onPromotePendingToNext,
  onReorderPendingFields,
  onDispatchNextField,
  onResetQueue,
}) => {
  const [draggedId, setDraggedId] = useState<CropFieldId | null>(null);
  const [dragOverId, setDragOverId] = useState<CropFieldId | null>(null);
  const [editingFieldId, setEditingFieldId] = useState<CropFieldId | null>(null);
  const [draftText, setDraftText] = useState<string>('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (editingFieldId && textareaRef.current) {
      textareaRef.current.focus();
      const len = textareaRef.current.value.length;
      textareaRef.current.setSelectionRange(len, len);
    }
  }, [editingFieldId]);

  const completedItems = queue.filter((q) => q.status === 'completed');
  const activeItem = queue.find((q) => q.status === 'active') ?? null;
  const pendingItems = queue.filter((q) => q.status === 'pending');
  const nextPendingItem = pendingItems[0] ?? null;

  const totalPendingSec = pendingItems.reduce((sum, item) => sum + item.estDurationSec, 0);
  const annotatedCount = queue.reduce(
    (count, item) => (fieldNotes[item.fieldId]?.text.trim() ? count + 1 : count),
    0
  );

  const openNoteEditor = (fieldId: CropFieldId) => {
    if (editingFieldId === fieldId) {
      setEditingFieldId(null);
      setDraftText('');
      return;
    }
    setEditingFieldId(fieldId);
    setDraftText(fieldNotes[fieldId]?.text ?? '');
  };

  const closeNoteEditor = () => {
    setEditingFieldId(null);
    setDraftText('');
  };

  const commitNote = (fieldId: CropFieldId) => {
    const trimmed = draftText.trim();
    if (!trimmed) {
      if (fieldNotes[fieldId]?.text) {
        onDeleteFieldNote(fieldId);
      }
      closeNoteEditor();
      return;
    }
    onSaveFieldNote(fieldId, trimmed);
    closeNoteEditor();
  };

  const renderNoteButton = (item: FieldMissionQueueItem) => {
    const hasNote = Boolean(fieldNotes[item.fieldId]?.text.trim());
    const isEditing = editingFieldId === item.fieldId;
    return (
      <button
        type="button"
        onClick={() => openNoteEditor(item.fieldId)}
        title={hasNote ? `Edit field note for ${item.name}` : `Add note for ${item.name}`}
        aria-expanded={isEditing}
        aria-label={hasNote ? `Edit note for ${item.name}` : `Add note for ${item.name}`}
        className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
          isEditing
            ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
            : hasNote
            ? 'border-emerald-900/20 bg-[#F4FAF6] hover:bg-emerald-50 text-emerald-800'
            : 'border-slate-200 bg-white hover:bg-emerald-50 text-slate-600'
        }`}
      >
        <StickyNote className="w-3 h-3 shrink-0" />
        <span>{isEditing ? 'Close' : hasNote ? 'Edit Note' : 'Note'}</span>
      </button>
    );
  };

  const renderNoteRegion = (item: FieldMissionQueueItem) => {
    const existing = fieldNotes[item.fieldId];
    const isEditing = editingFieldId === item.fieldId;

    if (isEditing) {
      return (
        <div
          className="mt-2 pt-2 border-t border-emerald-900/10 space-y-2"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <label
            htmlFor={`field-note-${item.fieldId}`}
            className="block text-[11px] font-medium text-slate-700"
          >
            Field Note — {item.fieldCode} {item.shortName}
          </label>
          <textarea
            id={`field-note-${item.fieldId}`}
            ref={textareaRef}
            rows={2}
            maxLength={MAX_NOTE_LENGTH}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                commitNote(item.fieldId);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                closeNoteEditor();
              }
            }}
            placeholder="Record soil moisture, irrigation schedule, weed clusters, or obstacles for later reference..."
            className="w-full rounded-md border border-emerald-900/20 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600 resize-y"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              {draftText.length}/{MAX_NOTE_LENGTH} · Ctrl+Enter to save
            </span>
            <div className="flex items-center gap-1.5">
              {existing?.text && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteFieldNote(item.fieldId);
                    closeNoteEditor();
                  }}
                  className="px-2 py-1 text-[11px] font-medium rounded border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 transition-colors flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove</span>
                </button>
              )}
              <button
                type="button"
                onClick={closeNoteEditor}
                className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                onClick={() => commitNote(item.fieldId)}
                className="px-2.5 py-1 text-[11px] font-semibold rounded bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Check className="w-3 h-3" />
                <span>Save Note</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (!existing?.text.trim()) return null;

    return (
      <div className="mt-1.5 pt-1.5 border-t border-emerald-900/10 flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => openNoteEditor(item.fieldId)}
          title="Click to edit field note"
          className="text-left text-xs text-slate-700 hover:text-emerald-900 leading-snug break-words flex-1 cursor-pointer"
        >
          <span className="font-medium text-emerald-800 mr-1.5">Note:</span>
          <span>{existing.text}</span>
        </button>
        <span className="text-[10px] font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0 mt-0.5">
          {existing.updatedAt}
        </span>
      </div>
    );
  };

  return (
    <section
      aria-label="Field Mission Priority Queue"
      className="bg-white border border-emerald-900/10 rounded-lg p-4 space-y-3.5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-900/10 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ListOrdered className="w-4 h-4 text-emerald-700 shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900">
              Field Mission List &amp; Priority Queue
            </h3>
          </div>
          <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
            <span className="tabular-nums">
              {completedItems.length}/{queue.length} fields completed
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{pendingItems.length} pending in queue</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {annotatedCount} {annotatedCount === 1 ? 'note' : 'notes'} saved
            </span>
            <span aria-hidden="true">·</span>
            <span>{cloudSyncUser ? 'Cloud synced' : 'Saved locally'}</span>
            <span aria-hidden="true">·</span>
            <span>Drag or use arrows to reorder priority</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {cloudSyncUser
            ? onSignOutCloudSync && (
                <button
                  type="button"
                  onClick={onSignOutCloudSync}
                  disabled={cloudSyncBusy}
                  title={`Signed in as ${cloudSyncUser.email || cloudSyncUser.displayName || 'Google account'}`}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-emerald-900/15 bg-[#F8FBF9] hover:bg-emerald-50 text-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5 text-slate-500" />
                  <span>Sign Out</span>
                </button>
              )
            : onSignInCloudSync && (
                <button
                  type="button"
                  onClick={onSignInCloudSync}
                  disabled={cloudSyncBusy}
                  title="Sign in with Google to sync field notes across devices"
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-emerald-900/15 bg-[#F8FBF9] hover:bg-emerald-50 text-emerald-800 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <LogIn className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{cloudSyncBusy ? 'Connecting...' : 'Sync Notes'}</span>
                </button>
              )}

          <button
            type="button"
            onClick={onResetQueue}
            className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-emerald-900/15 bg-[#F8FBF9] hover:bg-emerald-50 text-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            <span>Reset Order</span>
          </button>

          <button
            type="button"
            onClick={onDispatchNextField}
            disabled={!nextPendingItem || estopActive || isFaulted}
            title={
              nextPendingItem
                ? `Complete current field and start ${nextPendingItem.fieldCode} ${nextPendingItem.name}`
                : 'No pending fields left in queue'
            }
            className="px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 text-white transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {activePhase === 'MISSION_COMPLETE' ? (
              <Play className="w-3.5 h-3.5" />
            ) : (
              <FastForward className="w-3.5 h-3.5" />
            )}
            <span>
              {nextPendingItem
                ? `Dispatch Next (${nextPendingItem.fieldCode})`
                : 'Queue Complete'}
            </span>
          </button>
        </div>
      </div>

      {/* Mission Rows: Active -> Pending (Reorderable) -> Completed */}
      <div className="divide-y divide-emerald-900/10 border border-emerald-900/10 rounded-md overflow-hidden">
        {/* Currently Active Field */}
        {activeItem && (
          <div className="px-3 py-2.5 bg-[#F3FAF6]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 text-center font-mono text-[11px] font-bold text-emerald-800 shrink-0">
                  NOW
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {activeItem.fieldCode} · {activeItem.name}
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2">
                    <span className="font-mono text-emerald-700 font-medium tabular-nums">
                      Active Operation · {activeCoveragePct.toFixed(0)}%
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{activeItem.rowSpacingCm} cm rows</span>
                    <span aria-hidden="true">·</span>
                    <span>Weed pressure: {activeItem.weedPressure}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {renderNoteButton(activeItem)}
                <div className="w-20 h-1.5 rounded-full bg-emerald-900/10 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all duration-150"
                    style={{ width: `${Math.max(4, Math.min(100, activeCoveragePct))}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono tabular-nums text-emerald-800 font-semibold w-9 text-right">
                  {activeCoveragePct.toFixed(0)}%
                </span>
              </div>
            </div>
            {renderNoteRegion(activeItem)}
          </div>
        )}

        {/* Reorderable Pending Fields Priority Queue */}
        {pendingItems.map((item, idx) => {
          const isNextUp = idx === 0;
          const isEditing = editingFieldId === item.fieldId;
          const isDragging = draggedId === item.fieldId;
          const isDragOver = dragOverId === item.fieldId && draggedId !== item.fieldId;

          return (
            <div
              key={item.fieldId}
              draggable={!isEditing}
              onDragStart={(e) => {
                if (isEditing) {
                  e.preventDefault();
                  return;
                }
                setDraggedId(item.fieldId);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', item.fieldId);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverId !== item.fieldId) {
                  setDragOverId(item.fieldId);
                }
              }}
              onDragLeave={() => {
                if (dragOverId === item.fieldId) setDragOverId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const srcId = (e.dataTransfer.getData('text/plain') as CropFieldId) || draggedId;
                if (srcId && srcId !== item.fieldId) {
                  onReorderPendingFields(srcId, item.fieldId);
                }
                setDraggedId(null);
                setDragOverId(null);
              }}
              onDragEnd={() => {
                setDraggedId(null);
                setDragOverId(null);
              }}
              className={`px-3 py-2 transition-colors ${
                isDragOver
                  ? 'bg-emerald-50 ring-1 ring-inset ring-emerald-500'
                  : isDragging
                  ? 'bg-slate-50 opacity-50'
                  : 'bg-white hover:bg-[#FAFDFB]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`shrink-0 ${
                      isEditing
                        ? 'text-slate-300 cursor-default'
                        : 'text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing'
                    }`}
                    title="Drag to reorder pending field priority"
                    aria-hidden="true"
                  >
                    <GripVertical className="w-4 h-4" />
                  </span>

                  <span
                    className={`w-7 text-center font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                      isNextUp ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    #{idx + 1}
                  </span>

                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">
                      {item.fieldCode} · {item.name}
                    </div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2">
                      <span
                        className={
                          isNextUp ? 'text-emerald-700 font-medium' : 'text-slate-500'
                        }
                      >
                        {isNextUp ? 'Next Autonomous Operation' : 'Pending'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        ~{formatMinSec(item.estDurationSec)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          item.weedPressure === 'High'
                            ? 'text-amber-700 font-medium'
                            : 'text-slate-500'
                        }
                      >
                        Weed: {item.weedPressure}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Note & Priority Reorder Controls */}
                <div className="flex items-center gap-1 shrink-0">
                  {renderNoteButton(item)}

                  {!isNextUp && (
                    <button
                      type="button"
                      onClick={() => onPromotePendingToNext(item.fieldId)}
                      title="Promote to Priority #1 (Next Up)"
                      className="px-2 py-1 text-[11px] font-medium rounded border border-emerald-900/15 bg-[#F8FBF9] hover:bg-emerald-50 text-emerald-800 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <ArrowUpToLine className="w-3 h-3" />
                      <span>Next</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onMovePendingField(item.fieldId, -1)}
                    disabled={idx === 0}
                    title="Move higher in priority queue"
                    aria-label={`Move ${item.name} up`}
                    className="p-1.5 rounded border border-slate-200 bg-white hover:bg-emerald-50 disabled:opacity-30 disabled:hover:bg-white text-slate-600 transition-colors cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onMovePendingField(item.fieldId, 1)}
                    disabled={idx === pendingItems.length - 1}
                    title="Move lower in priority queue"
                    aria-label={`Move ${item.name} down`}
                    className="p-1.5 rounded border border-slate-200 bg-white hover:bg-emerald-50 disabled:opacity-30 disabled:hover:bg-white text-slate-600 transition-colors cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {renderNoteRegion(item)}
            </div>
          );
        })}

        {/* Completed Fields (Locked at Bottom) */}
        {completedItems.map((item) => (
          <div key={item.fieldId} className="px-3 py-2 bg-[#FAFDFB] text-slate-500">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="w-7 text-center font-mono text-[10px] font-semibold text-emerald-700 shrink-0">
                  DONE
                </span>
                <div className="text-xs font-medium text-slate-600 truncate">
                  {item.fieldCode} · {item.name}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {renderNoteButton(item)}
                <span className="text-[11px] font-mono text-emerald-700 shrink-0">Swept</span>
              </div>
            </div>
            {renderNoteRegion(item)}
          </div>
        ))}
      </div>

      {/* Compact Unboxed Footer Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500">
        <span>
          Next Up:{' '}
          <strong className="text-slate-800">
            {nextPendingItem
              ? `${nextPendingItem.fieldCode} ${nextPendingItem.shortName}`
              : 'All Fields Finished'}
          </strong>
        </span>
        <span>Pending Queue Est.: {formatMinSec(totalPendingSec)}</span>
      </div>
    </section>
  );
};
