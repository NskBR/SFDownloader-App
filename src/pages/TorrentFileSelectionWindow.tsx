import { Check, Disc3, Orbit, Layers, LockKeyhole, Minus } from "lucide-react";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { formatFileSize, getFileItemIcon } from "../components/torrent/filePresentation";
import { WindowSkeleton } from "../components/WindowSkeleton";
import "./torrent-transfer.css";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { TorrentWindowCloseButton } from "../components/torrent/TorrentWindowCloseButton";
import type { DownloadTask } from "../domain/download";
import * as service from "../services/downloadService";
import { useTranslation } from "../i18n";

export function TorrentFileSelectionWindow({ taskId }: { taskId: string }) {
  const { t } = useTranslation();
  const appWindow = getCurrentWindow();
  const selectionAnchor = useRef<number | null>(null);
  const [task, setTask] = useState<DownloadTask | null>(null);
  const [selection, setSelection] = useState<service.TorrentFileSelection | null>(null);
  const [original, setOriginal] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const currentTask = (await service.listDownloads()).find((item) => item.id === taskId);
      if (!currentTask?.infoHash) throw new Error("Torrent não foi encontrado na lista de downloads.");
      setTask(currentTask);
      const data = await service.getTorrentFileSelection(currentTask.infoHash);
      setOriginal(data.selectedFileIndexes);
      setSelection(data);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => { void load(); }, [load]);

  const lockedIndexes = useMemo(
    () => new Set(selection?.lockedFileIndexes ?? []),
    [selection?.lockedFileIndexes],
  );

  const setSelectedIndexes = useCallback((next: Set<number>) => {
    setSelection((current) => {
      if (!current) return current;
      current.lockedFileIndexes.forEach((index) => next.add(index));
      return {
        ...current,
        selectedFileIndexes: current.files.map((file) => file.index).filter((index) => next.has(index)),
      };
    });
  }, []);

  const selectAll = useCallback(() => {
    if (!selection) return;
    setSelectedIndexes(new Set(selection.files.map((file) => file.index)));
  }, [selection, setSelectedIndexes]);

  const deselectAll = useCallback(() => {
    setSelectedIndexes(new Set(lockedIndexes));
    selectionAnchor.current = null;
  }, [lockedIndexes, setSelectedIndexes]);

  const toggleFile = useCallback((index: number) => {
    if (!selection || saving || lockedIndexes.has(index)) return;
    const next = new Set(selection.selectedFileIndexes);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    selectionAnchor.current = index;
    setSelectedIndexes(next);
  }, [lockedIndexes, selection, setSelectedIndexes, saving]);

  const selectRow = useCallback((index: number, event: MouseEvent<HTMLDivElement>) => {
    if (!selection || saving || lockedIndexes.has(index)) return;
    const next = new Set(selection.selectedFileIndexes);
    if (event.shiftKey && selectionAnchor.current !== null) {
      const anchor = selection.files.findIndex((file) => file.index === selectionAnchor.current);
      const target = selection.files.findIndex((file) => file.index === index);
      if (anchor !== -1 && target !== -1) {
        const [start, end] = anchor < target ? [anchor, target] : [target, anchor];
        selection.files.slice(start, end + 1).forEach((file) => {
          if (!lockedIndexes.has(file.index)) next.add(file.index);
        });
      }
    } else if (event.ctrlKey || event.metaKey) {
      if (next.has(index)) next.delete(index);
      else next.add(index);
      selectionAnchor.current = index;
    } else {
      next.clear();
      next.add(index);
      selectionAnchor.current = index;
    }
    setSelectedIndexes(next);
  }, [lockedIndexes, selection, setSelectedIndexes, saving]);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (saving) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
        event.preventDefault();
        selectAll();
      } else if (event.key === "Escape") {
        deselectAll();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deselectAll, selectAll, saving]);

  const save = async () => {
    if (!selection || !task?.infoHash) return;
    setSaving(true);
    setError(null);
    try {
      await service.updateTorrentFileSelection(task.infoHash, selection.selectedFileIndexes);
      await appWindow.close();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setSaving(false);
    }
  };

  const onRowKeyDown = (index: number, event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      toggleFile(index);
    }
  };

  const selectedCount = selection?.selectedFileIndexes.length ?? 0;
  const fileCount = selection?.files.length ?? 0;
  const allSelected = fileCount > 0 && selectedCount === fileCount;
  const canDeselect = Boolean(selection?.selectedFileIndexes.some((index) => !lockedIndexes.has(index)));


  const selected = useMemo(() => new Set(selection?.selectedFileIndexes), [selection?.selectedFileIndexes]);
  const changed = selected.size !== original.length || original.some(index => !selected.has(index));
  const protectedOnly = fileCount > 0 && lockedIndexes.size === fileCount;
  const selectedSize = selection?.files.reduce((sum, file) =>
    selected.has(file.index) ? sum + file.size : sum, 0) ?? 0;

  // Leave the actions in view and scroll only the file list after six rows.
  const height = 204 + Math.max(1, Math.min(6, fileCount)) * 43
    + (lockedIndexes.size ? 30 : 0) + (error ? 60 : 0);
  useEffect(() => {
    if (!loading) void getCurrentWindow().setSize(new LogicalSize(640, height))
      .catch(reason => console.warn("Torrent editor resize", reason));
  }, [height, loading]);

  const close = () => void appWindow.close();
  return (
    <main className="tx-shell tx-editor">
      <header className="tx-head" data-tauri-drag-region>
        <Orbit size={19}/> Editar arquivos do torrent
        <button title={t.titlebar.minimizeTooltip} aria-label={t.titlebar.minimizeTooltip}
          onClick={() => void appWindow.minimize()}><Minus size={18}/></button>
        <TorrentWindowCloseButton title={t.titlebar.closeTooltip} onClose={close} size={18}/>
      </header>
      <div className="tx-hero">
        <span className="tx-disc"><Disc3 size={26}/></span>
        <div className="tx-copy">
          <h1 data-tooltip-overflow="" data-tooltip={task?.fileName}>{task?.fileName ?? "Torrent"}</h1>
          <small>{loading ? "Carregando arquivos…" : fileCount === 1 ? "1 arquivo" : fileCount + " arquivos"}</small>
        </div>
        {fileCount > 1 && !protectedOnly && <div className="tx-tools">
          <button disabled={saving || allSelected} onClick={selectAll}>Selecionar tudo</button>
          <span>·</span>
          <button disabled={saving || !canDeselect} onClick={deselectAll}>Limpar seleção</button>
        </div>}
      </div>
      <section className="tx-editor-body">
        {loading && <WindowSkeleton label="Carregando arquivos…"/>}
        {!loading && error && <div className="tx-editor-error" role="alert">
          <span title={error}>{error}</span>
          <button className="tx-btn" onClick={() => void load()}>Recarregar</button>
        </div>}
        {selection && !loading && <>
          <div className="tx-tree" role="group" aria-label="Arquivos do torrent">
            {selection.files.map(file => {
              const locked = lockedIndexes.has(file.index);
              const checked = selected.has(file.index);
              return <div key={file.index} className="tc-file-row" role="checkbox"
                aria-checked={checked} aria-disabled={locked || saving} tabIndex={locked || saving ? -1 : 0}
                onClick={event => selectRow(file.index, event)}
                onKeyDown={event => onRowKeyDown(file.index, event)}>
                <input type="checkbox" tabIndex={-1} aria-hidden="true" checked={checked} disabled={locked || saving}
                  onClick={event => event.stopPropagation()} onChange={() => toggleFile(file.index)}/>
                {getFileItemIcon(file.path)}
                <span className="tc-file-name" data-tooltip={file.path} data-tooltip-overflow>{file.path}</span>
                {locked && <span className="tx-lock" title="Arquivo protegido"><LockKeyhole size={14}/></span>}
                <span className="tc-file-size">{formatFileSize(file.size)}</span>
              </div>;
            })}
          </div>
          {lockedIndexes.size > 0 && <small className="tx-editor-note">
            <LockKeyhole size={13}/> Arquivos em andamento ou concluídos não podem ser removidos.
          </small>}
        </>}
      </section>
      <footer className="tx-foot">
        {selection && <><Layers size={19}/><strong>{formatFileSize(selectedSize)}</strong>
          <small>{selectedCount} de {fileCount} {selectedCount === 1 ? "selecionado" : "selecionados"}</small></>}
        <button className="tx-btn tx-push" onClick={close} disabled={saving}>
          {protectedOnly || !selection ? t.common.close : t.common.cancel}
        </button>
        {selection && !protectedOnly && <button className="tx-btn tx-primary"
          disabled={!changed || !selectedCount || saving || loading} onClick={() => void save()}>
          <Check size={16}/>{saving ? "Salvando…" : "Salvar seleção"}
        </button>}
      </footer>
    </main>
  );
}
