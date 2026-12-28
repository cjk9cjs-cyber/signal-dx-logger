import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { cellText, columnById, columnWidth, DEFAULT_WIDTHS, loadLayout, LOG_COLUMNS, storeLayout, type ColumnId, type ColumnWidths } from "../columns.ts";
import { flagCode } from "../flags.ts";
import { operatorCall } from "../dxcc.ts";
import type { Qso } from "../types.ts";

type LogTableProps = {
  qsos: Qso[];
  total: number;
  query: string;
  band: string;
  mode: string;
  selectedIds: string[];
  activeCall: string;
  onQuery: (value: string) => void;
  onBand: (value: string) => void;
  onMode: (value: string) => void;
  onSelect: (qso: Qso, mods: { toggle: boolean; range: boolean }) => void;
  onEdit: (qso: Qso) => void;
  onLookup: () => void;
  onLotw: () => void;
  onQslShack: () => void;
  onDelete: () => void;
  onClear: () => void;
  onAdd: () => void;
  countryCount: number;
  countryTotal: number;
  bands: string[];
  modes: string[];
};

export function LogTable({
  qsos,
  total,
  query,
  band,
  mode,
  selectedIds,
  activeCall,
  onQuery,
  onBand,
  onMode,
  onSelect,
  onEdit,
  onLookup,
  onLotw,
  onQslShack,
  onDelete,
  onClear,
  onAdd,
  countryCount,
  countryTotal,
  bands,
  modes,
}: LogTableProps) {
  const activeOperator = operatorCall(activeCall);
  const initialLayout = useRef(loadLayout());
  const [columns, setColumns] = useState<ColumnId[]>(() => initialLayout.current.ids);
  const [widths, setWidths] = useState<ColumnWidths>(() => initialLayout.current.widths);
  const widthsRef = useRef(widths);
  const columnsRef = useRef(columns);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; count: number; qso: Qso } | null>(null);
  const [dragId, setDragId] = useState<ColumnId | null>(null);
  const [dropId, setDropId] = useState<ColumnId | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const resizing = useRef(false);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("mousedown", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [menu]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Delete") return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea, select")) return;
      if (selectedIds.length === 0) return;
      event.preventDefault();
      onDelete();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDelete, selectedIds]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenu(null);
      onClear();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClear]);

  useEffect(() => {
    widthsRef.current = widths;
    columnsRef.current = columns;
    storeLayout(columns, widths);
  }, [columns, widths]);

  useEffect(() => {
    if (!pickerOpen) return;
    function onPointer(event: MouseEvent) {
      if (!pickerRef.current?.contains(event.target as Node)) setPickerOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [pickerOpen]);

  function rememberColumns(next: ColumnId[]) {
    columnsRef.current = next;
    storeLayout(next, widthsRef.current);
    setColumns(next);
  }

  function moveColumn(from: ColumnId, to: ColumnId) {
    if (from === to) return;
    const next = columnsRef.current.filter((id) => id !== from);
    const index = next.indexOf(to);
    if (index < 0) return;
    next.splice(index, 0, from);
    rememberColumns(next);
  }

  function toggleColumn(id: ColumnId) {
    const current = columnsRef.current;
    if (current.includes(id)) {
      if (current.length === 1) return;
      rememberColumns(current.filter((item) => item !== id));
      return;
    }
    rememberColumns([...current, id]);
  }

  function startResize(event: ReactPointerEvent<HTMLElement>, id: ColumnId) {
    event.preventDefault();
    event.stopPropagation();
    resizing.current = true;
    const startX = event.clientX;
    const start = columnWidth(id, widthsRef.current);
    let next = start;
    document.body.classList.add("column-resizing");
    event.currentTarget.setPointerCapture?.(event.pointerId);
    function paint(px: number) {
      const table = tableRef.current;
      const col = table?.querySelector(`col[data-col="${id}"]`);
      if (col instanceof HTMLElement) col.style.width = `${px}px`;
      if (table) {
        const total = columnsRef.current.reduce((sum, columnId) => sum + (columnId === id ? px : columnWidth(columnId, widthsRef.current)), 0);
        table.style.width = `${total}px`;
      }
    }
    let finished = false;
    function move(ev: { clientX: number }) {
      next = Math.min(520, Math.max(48, Math.round(start + ev.clientX - startX)));
      paint(next);
    }
    function up() {
      if (finished) return;
      finished = true;
      resizing.current = false;
      document.body.classList.remove("column-resizing");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("mouseup", up);
      const saved = { ...widthsRef.current, [id]: next };
      widthsRef.current = saved;
      storeLayout(columnsRef.current, saved);
      setWidths(saved);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("mousemove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("mouseup", up);
  }

  return (
    <section className="log">
      <div className="log-toolbar">
        <input
          className="search"
          value={query}
          placeholder="Search call, name, country, comment"
          onChange={(event) => onQuery(event.target.value)}
        />
        <select value={band} onChange={(event) => onBand(event.target.value)} aria-label="Filter band">
          <option value="all">All bands</option>
          {bands.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select value={mode} onChange={(event) => onMode(event.target.value)} aria-label="Filter mode">
          <option value="all">All modes</option>
          {modes.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <button type="button" className="ghost" title="Add a QSO (Ctrl+N)" onClick={onAdd}>
          Add QSO
        </button>
        <div className="column-picker" ref={pickerRef}>
          <button type="button" className={pickerOpen ? "ghost on" : "ghost"} title="Show or hide columns" onClick={() => setPickerOpen((open) => !open)}>
            Columns
          </button>
          {pickerOpen ? (
            <div className="column-menu" role="group" aria-label="Show or hide columns">
              <p>Check a column to show it. Uncheck one to remove it.</p>
              {LOG_COLUMNS.map((column) => {
                const shown = columns.includes(column.id);
                return (
                  <label key={column.id}>
                    <input
                      type="checkbox"
                      checked={shown}
                      disabled={shown && columns.length === 1}
                      onChange={() => toggleColumn(column.id)}
                    />
                    {column.label}
                  </label>
                );
              })}
            </div>
          ) : null}
        </div>
        <span className="log-count">
          <span>{qsos.length === total ? `${total.toLocaleString()} QSOs` : `${qsos.length.toLocaleString()} of ${total.toLocaleString()}`}</span>
          <span>
            {qsos.length === total
              ? `${countryTotal.toLocaleString()} countries`
              : `${countryCount.toLocaleString()} of ${countryTotal.toLocaleString()} countries`}
          </span>
        </span>
      </div>
      <div className="table-scroll">
        <table
          ref={tableRef}
          className="log-table"
          style={{ width: columns.reduce((sum, id) => sum + columnWidth(id, widths), 0) }}
        >
          <colgroup>
            {columns.map((id) => (
              <col key={id} data-col={id} style={{ width: columnWidth(id, widths) }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {columns.map((id) => {
                const column = columnById(id);
                return (
                  <th
                    key={id}
                    className={dropId === id && dragId !== id ? "drop-target" : undefined}
                    onPointerDown={(event) => {
                      const edge = event.currentTarget.getBoundingClientRect().right - event.clientX;
                      if (edge <= 14) startResize(event, id);
                    }}
                    onDoubleClick={(event) => {
                      const edge = event.currentTarget.getBoundingClientRect().right - event.clientX;
                      if (edge > 14) return;
                      event.preventDefault();
                      event.stopPropagation();
                      const saved = { ...widthsRef.current, [id]: DEFAULT_WIDTHS[id] };
                      widthsRef.current = saved;
                      storeLayout(columnsRef.current, saved);
                      setWidths(saved);
                    }}
                    onDragStart={(event) => {
                      if (resizing.current || (event.target as HTMLElement).closest(".column-resize, .column-hide")) {
                        event.preventDefault();
                        return;
                      }
                      setDragId(id);
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setDropId(null);
                    }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDropId(id);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      if (dragId) moveColumn(dragId, id);
                      setDragId(null);
                      setDropId(null);
                    }}
                  >
                    <span
                      className="column-label"
                      draggable
                      onDragStart={(event) => {
                        if (resizing.current) {
                          event.preventDefault();
                          return;
                        }
                        event.stopPropagation();
                        setDragId(id);
                      }}
                    >
                      {column.label}
                    </span>
                    <button
                      type="button"
                      className="column-hide"
                      aria-label={`Remove ${column.label}`}
                      title={`Remove ${column.label}`}
                      disabled={columns.length === 1}
                      onClick={(event) => {
                        event.stopPropagation();
                        toggleColumn(id);
                      }}
                    >
                      ×
                    </button>
                    <span className="column-resize" role="separator" aria-orientation="vertical" aria-label={`Resize ${column.label}`} />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {qsos.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="empty">
                  {total === 0
                    ? "The log is empty. Use Logbook \u2192 Add QSO, or import an ADIF or ADIX file."
                    : "No QSOs match this view."}
                </td>
              </tr>
            ) : (
              qsos.map((qso, index) => {
                const same = activeOperator.length >= 3 && operatorCall(qso.call) === activeOperator;
                const band = Math.floor(index / 2) % 2 === 1;
                const className = [selectedIds.includes(qso.id) ? "selected" : "", same ? "same-call" : "", band ? "band" : ""]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <tr
                    key={qso.id}
                    className={className || undefined}
                    onClick={(event) => onSelect(qso, { toggle: event.ctrlKey || event.metaKey, range: event.shiftKey })}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      const already = selectedIds.includes(qso.id);
                      if (!already) onSelect(qso, { toggle: false, range: false });
                      setMenu({ x: event.clientX, y: event.clientY, count: already ? selectedIds.length : 1, qso });
                    }}
                  >
                    {columns.map((id) => {
                      const column = columnById(id);
                      const text = cellText(id, qso);
                      const className = [
                        column.mono ? "mono" : "",
                        id === "call" ? "call-cell" : "",
                        id === "qsl" || ((id === "lotwSent" || id === "lotwRcvd") && text === "Yes") ? "qsl-cell" : "",
                      ]
                        .filter(Boolean)
                        .join(" ");
                      if (id === "flag") {
                        const code = flagCode(qso.dxcc);
                        return (
                          <td key={id} className="flag-cell">
                            {code ? <span className={`fi fi-${code} country-flag`} role="img" aria-label={qso.country} title={qso.country} /> : null}
                          </td>
                        );
                      }
                      return (
                        <td key={id} className={className || undefined}>
                          {text}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {menu ? (
        <div className="row-menu" style={{ left: menu.x, top: menu.y }} onMouseDown={(event) => event.stopPropagation()}>
          <button
            type="button"
            onClick={() => {
              const qso = menu.qso;
              setMenu(null);
              onEdit(qso);
            }}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => {
              setMenu(null);
              onLookup();
            }}
          >
            {menu.count > 1 ? `Update ${menu.count} QSOs from QRZ` : "Update from QRZ"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMenu(null);
              onLotw();
            }}
          >
            {lotwMenuLabel(menu, qsos, selectedIds)}
          </button>
          <button
            type="button"
            onClick={() => {
              setMenu(null);
              onQslShack();
            }}
          >
            {menu.count > 1 ? `Send ${menu.count} QSOs to QSL Shack` : "Send to QSL Shack"}
          </button>
          <button
            type="button"
            className="danger"
            onClick={() => {
              setMenu(null);
              onDelete();
            }}
          >
            {menu.count > 1 ? `Delete ${menu.count} QSOs` : "Delete QSO"}
          </button>
        </div>
      ) : null}
    </section>
  );
}

function lotwMenuLabel(menu: { count: number; qso: Qso }, qsos: Qso[], selectedIds: string[]): string {
  const chosen = menu.count > 1 ? qsos.filter((qso) => selectedIds.includes(qso.id)) : [menu.qso];
  const again = chosen.length > 0 && chosen.every((qso) => qso.lotwSent === "Y");
  if (menu.count > 1) return again ? `Resend ${menu.count} QSOs to LoTW` : `Send ${menu.count} QSOs to LoTW`;
  return again ? "Resend to LoTW" : "Send to LoTW";
}
