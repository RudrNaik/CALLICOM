// src/components/GadgetAmmo.jsx
import { useEffect, useMemo } from "react";
import {
  MIXED_GADGETS,
  EX_KEY,
  MAG_KEY,
  RES_KEY,
  clamp0,
  getEffectiveMax,
  getGadgetAmmoHeader,
  getGadgetAmmoText,
  sanitizeGadgetAmmo,
  sumNonNeg,
  isMixedGadget,
  isExpendableGadget,
  getInitialGadgetAmmo,
  getCharSecGadget,
  updateMixedGadgetAmmo,
  useExpendableGadget,
  resupplyExpendableGadget,
  hasExplicitGadgetAmmo,
} from "../../../../engine/characterManager/equipmentEngine";

export default function GadgetAmmo({
  isEditing,
  isActive, // only save to LS when actually in play
  gadgetId,
  config, // mixed: maxGrenades/maxRounds/maxStims/maxSpecAmmo; expendables: { max }
  gadgetAmmo, // Record<string, number>
  setGadgetAmmo,
  itemById,
  classGadget,
  characterId, // distinguishes which character this ammo belongs to for reload effects
  ownedOptionIds = [], // ids purchased in Logistics (see equipmentEngine.getPurchasedGadgetIds) — narrows option pickers below to what's actually been bought
}) {
  const options = config?.options || [];
  const optionIds = useMemo(() => new Set(options.map((o) => o.id)), [options]);

  /**
   * Specifies what ammo types are considered mix munitions.
   */
  const isMixed = useMemo(
    () => isMixedGadget(gadgetId),
    [gadgetId],
  );

  // Determines if this is an expendable gadget. Everything that isn't mixed + has a max pool is considered expendable.
  const isExpendable = useMemo(
    () => isExpendableGadget(gadgetId, config),
    [gadgetId, config],
  );

  /** 
   * The effective maximum of that gadget.
   */
  const effectiveMax = useMemo(() => getEffectiveMax(gadgetId, classGadget, config), [gadgetId, classGadget, config]);

  const sanitize = (obj) => sanitizeGadgetAmmo(obj, isMixed, isExpendable, optionIds, effectiveMax);

  /**
   * Determines if the gadgetAmmo UI should render if it is either an expendable gadget (has charges/ammo) or is mixed munitions (has charges/ammo but also multiple selections)
   */
  const shouldRender = useMemo(
    () => hasExplicitGadgetAmmo(gadgetId, config, isMixed, isExpendable),
    [config, gadgetId, isExpendable, isMixed],
  );

  const currentUses = Number.isFinite(gadgetAmmo?.[EX_KEY]) ? gadgetAmmo[EX_KEY] : null;

  const { title, max } = useMemo(
    () => getGadgetAmmoHeader(gadgetId, config, isExpendable, effectiveMax),
    [gadgetId, config, isExpendable, effectiveMax]
  );

  const headerText = useMemo(
    () => getGadgetAmmoText(gadgetId, config, isExpendable, effectiveMax),
    [config, gadgetId, isExpendable, effectiveMax]
  );

  /**
   * Re-sanitize the ammo state stored on the character whenever the gadget
   * selection (or what counts as its pool) changes.
   */
  useEffect(() => {
    if (!config) return;
    const initial = getInitialGadgetAmmo(gadgetId, classGadget, config, gadgetAmmo);
    setGadgetAmmo(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gadgetId, characterId, isMixed, isExpendable, effectiveMax, config]);

  /**
   * get rid of unknown keys when the weapon selection changes.
   */
  useEffect(() => {
    if (!config || !isMixed) return;
    const pruned = sanitize(gadgetAmmo || {});
    if (JSON.stringify(pruned) !== JSON.stringify(gadgetAmmo || {})) {
      setGadgetAmmo(pruned);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optionIds, isMixed, effectiveMax, config]);

  if (!config || !shouldRender) return null;

  const setMixedValue = (id, nextVal) => {
    const next = updateMixedGadgetAmmo(gadgetAmmo, id, nextVal, max);
    if (!next) return;

    setGadgetAmmo(next);
  };

  // ------- Render -------
  return (
    <div className="mt-1 rounded-xs border border-orange-500/40 bg-neutral-900/50 p-3">
      <h4 className="text-orange-300 font-semibold mb-2">{title}</h4>
      {headerText && <p className="text-xs text-gray-400 mb-2">{headerText}</p>}

      {/* MIXED MUNITIONS (UBGL / AMS / Spec / Stims / Demo Dogs) */}
      {isMixed && (
        <div className="text-xs">
          {options.map((opt) => {
            const rules = itemById?.[opt.id]?.rulesText;
            const count = Number.isFinite(gadgetAmmo?.[opt.id])
              ? gadgetAmmo[opt.id]
              : 0;

            if (!isEditing && count <= -1) return null;
            // Only show ammo variants actually bought in Logistics (see
            // equipmentEngine.getPurchasedGadgetIds) — even a $0 one needs
            // its own purchase now, not just owning the parent gadget.
            if (!ownedOptionIds.includes(opt.id)) return null;
            return (
              <div
                key={opt.id}
                className="flex items-start justify-between gap-2 mb-1"
              >
                {/* Label + rules */}
                <div className="flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xs font-semibold">{opt.label}</span>
                    {rules && (
                      <span className="text-[10px] text-gray-400 whitespace-pre-line">{rules}</span>
                    )}
                  </div>
                </div>

                {/* Input in edit / live readout while not editing */}
                {isActive || isEditing ? (
                  <div className="flex items-center gap-1">
                    {/* Decrement */}
                    <button
                      onClick={() => setMixedValue(opt.id, count - 1)}
                      disabled={count <= -1}
                      className="w-6 h-6 rounded bg-neutral-800 hover:bg-neutral-700 text-white disabled:opacity-40"
                    >
                      −
                    </button>

                    {/* Value */}
                    <div
                      className={`w-8 text-center text-xs font-mono rounded ${
                        count <= -1
                          ? "bg-neutral-900 text-gray-500"
                          : "bg-neutral-900 text-yellow-400"
                      }`}
                    >
                      {count <= -1 ? "—" : count}
                    </div>

                    {/* Increment */}
                    <button
                      onClick={() => setMixedValue(opt.id, count + 1)}
                      className="w-6 h-6 rounded bg-neutral-800 hover:bg-neutral-700 text-white"
                    >
                      +
                    </button>

                    {/* Deselect */}
                    <button
                      onClick={() => setMixedValue(opt.id, -1)}
                      className="ml-1 px-2 h-6 rounded bg-neutral-900 hover:bg-neutral-800 text-[10px] text-gray-400"
                      title="Deselect"
                    >
                      OFF
                    </button>
                  </div>
                ) : (
                  <p className="px-2 py-1 rounded-xs bg-neutral-900">
                    <span className="text-yellow-400">{count}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Trapper Hacks */}
      {gadgetId === "thinkpad" && (
        <div className="text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {options.map((opt) => {
              const rules = itemById?.[opt.id]?.rulesText;
              if (!ownedOptionIds.includes(opt.id)) return null;
              return (
                <div
                  key={opt.id}
                  className="p-3 rounded border border-neutral-700 bg-neutral-900/40"
                >
                  <div className="text-orange-300 font-semibold">
                    {opt.label}
                  </div>
                  {rules && (
                    <p className="mt-1 text-[11px] text-gray-300 leading-relaxed whitespace-pre-wrap break-words">
                      {rules}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* EXPENDABLES (pooled counter with Use/Resupply) */}
      {isExpendable && (
        <div className="flex items-center justify-between gap-3">
          <div className="text-2xl px-2 py-1 rounded bg-neutral-900 text-yellow-400 shadow">
            <span>
              {Math.max(0, currentUses === null ? effectiveMax : currentUses)}
            </span>
            {" "}/ {effectiveMax}
          </div>

          {isActive && (
            <div className="flex gap-2">
              <button
                onClick={() => {
                  const next = useExpendableGadget(gadgetAmmo, effectiveMax);
                  if (!next) return;
                  setGadgetAmmo(next);
                }}
                disabled={
                  !isActive ||
                  (Number.isFinite(gadgetAmmo?.[EX_KEY])
                    ? gadgetAmmo[EX_KEY] <= 0
                    : false)
                }
                className="bg-orange-600 hover:bg-orange-700 text-white px-3 py-1 rounded disabled:opacity-40 text-sm"
              >
                Use
              </button>

              <button
                onClick={() => {
                  const next = resupplyExpendableGadget(gadgetAmmo, effectiveMax);
                  setGadgetAmmo(next);
                }}
                className="bg-green-700 hover:bg-green-800 text-white px-3 py-1 rounded text-sm"
              >
                Resupply
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
