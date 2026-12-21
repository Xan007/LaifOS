import { springs } from '../../lib/motion';
import { Input, IconButton, Button } from '../../components/ui/Controls';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { useState } from 'react';
import { ArrowUp, ArrowDown, Plus, GripVertical, Trash2, CornerDownRight, Undo2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { outline, rebuild, remove, move, type Row, type Placement } from './outline';
import { useOutlineDrag } from './hooks/useOutlineDrag';
import { step, type Plan } from './model';

const names = { stage: 'Etapa', step: 'Paso', sub: 'Subpaso' };
export function Editor({ plan, set }: { plan: Plan; set: (p: Plan) => void }) {
  const rows = outline(plan);
  const [selected, select] = useState<string>();
  const [destination, choose] = useState(false);
  const [previous, remember] = useState<Plan>();
  const item = rows.find((r) => r.id === selected);
  const siblings = rows.filter((r) => r.parent === item?.parent);
  const index = item ? siblings.indexOf(item) : -1;
  const available = item ? remove(rows, item) : [];
  function close() {
    select(undefined);
    choose(false);
  }
  function commit(next: Row[]) {
    remember(plan);
    set(rebuild(plan, next));
    close();
  }
  function shift(source: Row, target: Row, placement: Placement) {
    commit(move(rows, source, target, placement));
  }
  const drag = useOutlineDrag(rows, shift);
  function add(kind: Row['kind'], parent?: string, after?: Row) {
    const id = step().id;
    const row: Row = { kind, id, parent, label: '' };
    const next = [...rows, row];
    if (kind === 'stage') next.push({ kind: 'step', id: step().id, parent: id, label: '' });
    commit(after ? move(next, row, after, 'after') : next);
    requestAnimationFrame(() => document.getElementById('row-' + id)?.focus());
  }
  return (
    <>
      <Input
        maxLength={280}
        className="pl-title"
        placeholder="Nombre del plan"
        aria-label="Nombre del plan"
        autoFocus={!plan.title}
        value={plan.title}
        onChange={(e) => set({ ...plan, title: e.target.value })}
      />
      <div className="pl-instruction">
        <span>Arrastra los puntos o tócalos para ver opciones.</span>
        {previous && (
          <IconButton
            aria-label="Deshacer último cambio"
            title="Deshacer último cambio"
            onClick={() => {
              const labels = new Map(rows.map((r) => [r.id, r.label]));
              set(
                rebuild(
                  plan,
                  outline(previous).map((r) => ({
                    ...r,
                    label: labels.get(r.id) ?? r.label,
                  })),
                ),
              );
              remember(undefined);
            }}
          >
            <Undo2 size={16} />
          </IconButton>
        )}
      </div>
      <div ref={drag.root} className="pl-outline">
        {rows.map((row, i) => {
          const next = rows[i + 1];
          const parent =
            row.kind === 'stage'
              ? row.id
              : row.kind === 'step'
                ? row.parent
                : rows.find((r) => r.id === row.parent)?.parent;
          return (
            <motion.div key={row.id} layout="position" transition={springs.snappy}>
              <div className={'pl-edit-row pl-edit-' + row.kind} data-row={row.id}>
                <IconButton
                  className="pl-grip"
                  aria-label={'Mover u opciones de ' + (row.label || names[row.kind])}
                  aria-haspopup="dialog"
                  onPointerDown={(e) => drag.start(e, row)}
                  onClick={(e) => {
                    if (!e.detail || !drag.dragged.current) select(row.id);
                  }}
                >
                  <GripVertical size={18} />
                </IconButton>
                <Input
                  maxLength={row.kind === 'stage' ? 160 : 240}
                  id={'row-' + row.id}
                  aria-label={names[row.kind] + ' ' + (i + 1)}
                  placeholder={row.kind === 'stage' ? 'Etapa (opcional)' : names[row.kind]}
                  value={row.label}
                  onChange={(e) =>
                    set(
                      rebuild(
                        plan,
                        rows.map((r) => (r === row ? { ...r, label: e.target.value } : r)),
                      ),
                    )
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      if (row.kind === 'stage' && next?.kind === 'step')
                        document.getElementById('row-' + next.id)?.focus();
                      else if (row.kind === 'stage') add('step', row.id);
                      else add(row.kind, row.parent, row);
                    }
                  }}
                />
              </div>
              {(!next || next.kind === 'stage') && (
                <Button className="pl-add" onClick={() => add('step', parent)}>
                  <Plus size={14} />
                  Paso
                </Button>
              )}
            </motion.div>
          );
        })}
        <Button className="pl-add" onClick={() => add('stage')}>
          <Plus size={14} />
          Etapa
        </Button>
      </div>
      <AnimatePresence>
        {item && (
          <BottomSheet title={destination ? 'Mover a' : item.label || names[item.kind]} close={close}>
            <div className="pl-row-menu">
              {destination ? (
                available.map((target) =>
                  target.kind === 'sub' ? null : (
                    <Button
                      key={target.id}
                      className={target.kind === 'step' ? 'pl-nest-option' : ''}
                      onClick={() => shift(item, target, 'inside')}
                    >
                      {target.kind === 'step' && <CornerDownRight size={15} />}
                      {target.kind === 'step' ? 'Subpaso de ' : 'Paso en '}
                      {target.label || 'etapa sin nombre'}
                    </Button>
                  ),
                )
              ) : (
                <>
                  {item.kind !== 'sub' && (
                    <Button onClick={() => add(item.kind === 'stage' ? 'step' : 'sub', item.id)}>
                      <Plus size={16} />
                      {item.kind === 'stage' ? 'Añadir paso' : 'Añadir subpaso'}
                    </Button>
                  )}
                  {item.kind !== 'stage' && (
                    <Button onClick={() => choose(true)}>
                      <CornerDownRight size={16} />
                      Mover a otra etapa o paso
                    </Button>
                  )}
                  {index > 0 && (
                    <Button onClick={() => shift(item, siblings[index - 1], 'before')}>
                      <ArrowUp size={16} />
                      Subir
                    </Button>
                  )}
                  {index < siblings.length - 1 && (
                    <Button onClick={() => shift(item, siblings[index + 1], 'after')}>
                      <ArrowDown size={16} />
                      Bajar
                    </Button>
                  )}
                  <Button onClick={() => commit(available)}>
                    <Trash2 size={16} />
                    Eliminar {names[item.kind].toLowerCase()}
                    {available.length < rows.length - 1 ? ' y su contenido' : ''}
                  </Button>
                </>
              )}
            </div>
          </BottomSheet>
        )}
      </AnimatePresence>
    </>
  );
}
