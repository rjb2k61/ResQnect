import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Lock, PackagePlus, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useReliefData } from '../hooks/useReliefData';
import { ApiError } from '../lib/errors';
import type { AlternativeVillage } from '../types/db';
import { ErrorAlert } from '../components/ui/ErrorAlert';

export function NgoPortalPage() {
  const { profile } = useAuth();
  const {
    ngos,
    villages,
    inventory,
    statuses,
    resources,
    selectedResource,
    updateInventory,
    reserveShipment,
    pushToast,
  } = useReliefData();

  const isNgo = profile?.role === 'ngo' && Boolean(profile.ngo_id);
  const myNgoId = profile?.ngo_id ?? '';

  const myStock = inventory.find(
    (i) => i.ngo_id === myNgoId && i.resource_id === selectedResource,
  );

  const [stockQty, setStockQty] = useState('0');
  const [savingStock, setSavingStock] = useState(false);

  const [destVillage, setDestVillage] = useState(villages[0]?.id ?? 'village-d');
  const [shipResource, setShipResource] = useState(selectedResource);
  const [shipQty, setShipQty] = useState('100');
  const [shipEta, setShipEta] = useState('');
  const [reserving, setReserving] = useState(false);

  const [shipError, setShipError] = useState<string | null>(null);
  const [alternatives, setAlternatives] = useState<AlternativeVillage[]>([]);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setStockQty(String(myStock?.available_qty ?? 0));
  }, [myStock?.available_qty, selectedResource]);

  useEffect(() => {
    setShipResource(selectedResource);
  }, [selectedResource]);

  useEffect(() => {
    if (villages.length > 0 && !villages.some((v) => v.id === destVillage)) {
      setDestVillage(villages[0].id);
    }
  }, [destVillage, villages]);

  async function handleSaveStock(e: FormEvent) {
    e.preventDefault();
    const qty = Number(stockQty);
    if (!Number.isInteger(qty) || qty < 0) {
      pushToast({
        tone: 'error',
        title: 'Invalid quantity',
        description: 'Enter a non-negative integer.',
      });
      return;
    }
    setSavingStock(true);
    try {
      await updateInventory(selectedResource, qty);
      pushToast({
        tone: 'success',
        title: 'Inventory updated',
        description: `${myNgoId} ${selectedResource} stock set to ${qty}.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Unable to save inventory.',
      });
    } finally {
      setSavingStock(false);
    }
  }

  async function handleReserveShipment(e: FormEvent) {
    e.preventDefault();
    setShipError(null);
    setAlternatives([]);

    const qty = Number(shipQty);
    if (!Number.isInteger(qty) || qty <= 0) {
      setShipError('Shipment quantity must be a positive whole number.');
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }

    setReserving(true);
    try {
      const shipmentId = await reserveShipment({
        village_id: destVillage,
        resource_id: shipResource,
        quantity: qty,
        eta: shipEta ? new Date(shipEta).toISOString() : null,
      });
      pushToast({
        tone: 'success',
        title: `Shipment #${shipmentId} reserved`,
        description: `Committed ${qty} ${shipResource} to ${destVillage}.`,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setShipError(err.message);
        setAlternatives(err.detail.alternatives ?? []);
      } else {
        setShipError(err instanceof Error ? err.message : 'Unable to reserve shipment.');
      }
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setReserving(false);
    }
  }

  const resUnit = resources.find((r) => r.id === shipResource)?.unit ?? 'units';

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="border border-[#1C231A]/20 bg-white p-6">
          <div className="flex items-center gap-2.5 border-b border-[#1C231A]/15 pb-3.5">
            <PackagePlus className="h-4 w-4 text-[#1C231A]" aria-hidden="true" />
            <h2 className="font-display text-xl font-medium uppercase leading-none text-[#141310]">
              Update NGO Inventory ({selectedResource})
            </h2>
          </div>

          {!isNgo ? (
            <div className="mt-4 flex items-center gap-2 border border-[#1C231A]/20 bg-[#EBECDA] p-3.5 text-xs text-[#1C231A]">
              <Lock className="h-4 w-4 text-[#5C635A]" aria-hidden="true" />
              Sign in as an NGO operator to update warehouse stock or reserve shipments.
            </div>
          ) : (
            <form onSubmit={handleSaveStock} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="ngo-stock-qty"
                  className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A]"
                >
                  {ngos.find((n) => n.id === myNgoId)?.name ?? myNgoId} — Available {selectedResource}
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    id="ngo-stock-qty"
                    type="number"
                    min={0}
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    className="flex-1 border border-[#1C231A]/30 bg-white px-3 py-2 font-mono text-sm text-[#1C231A] focus:border-[#1C231A] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingStock}
                    className="bg-[#AEE76E] px-5 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-60"
                  >
                    {savingStock ? 'Saving…' : 'Save Stock'}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="mt-6 border-t border-[#1C231A]/15 pt-5">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5C635A]">
              Shared NGO Stock Visibility
            </h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1C231A]/20 bg-[#EBECDA]/55 text-[10px] font-medium uppercase tracking-[0.12em] text-[#5C635A]">
                  <tr>
                    <th className="px-3 py-2.5">Organization</th>
                    <th className="px-3 py-2.5 text-right">Food</th>
                    <th className="px-3 py-2.5 text-right">Water</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C231A]/12">
                  {ngos.map((ngo) => {
                    const food =
                      inventory.find((i) => i.ngo_id === ngo.id && i.resource_id === 'food')
                        ?.available_qty ?? 0;
                    const water =
                      inventory.find((i) => i.ngo_id === ngo.id && i.resource_id === 'water')
                        ?.available_qty ?? 0;
                    return (
                      <tr key={ngo.id} className="transition-colors hover:bg-[#EBECDA]/55">
                        <td className="px-3 py-2.5 font-medium text-[#1C231A]">
                          {ngo.name}
                          {ngo.id === myNgoId && (
                            <span className="ml-2 bg-[#AEE76E] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#1C231A]">
                              You
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#1C231A]">
                          {food.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#1C231A]">
                          {water.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="border border-[#1C231A]/20 bg-white p-6">
          <div className="flex items-center gap-2.5 border-b border-[#1C231A]/15 pb-3.5">
            <Send className="h-4 w-4 text-[#1C231A]" aria-hidden="true" />
            <h2 className="font-display text-xl font-medium uppercase leading-none text-[#141310]">
              Reserve Direct Shipment (Duplicate-Protected)
            </h2>
          </div>

          <form onSubmit={handleReserveShipment} className="mt-4 space-y-4">
            <ErrorAlert
              ref={errorRef}
              title="Shipment reservation blocked"
              message={shipError}
              alternatives={alternatives}
              unit={resUnit}
              onSelectAlternative={(alt) => {
                setDestVillage(alt.village_id);
                setShipQty(String(alt.uncommitted_qty));
                setShipError(null);
                setAlternatives([]);
              }}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ship-village"
                  className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A]"
                >
                  Destination Village
                </label>
                <select
                  id="ship-village"
                  disabled={!isNgo}
                  value={destVillage}
                  onChange={(e) => setDestVillage(e.target.value)}
                  className="mt-1.5 w-full border border-[#1C231A]/30 bg-white px-3 py-2 text-sm text-[#1C231A] focus:border-[#1C231A] focus:outline-none disabled:bg-[#EBECDA]/45 disabled:opacity-70"
                >
                  {villages.map((v) => {
                    const st = statuses.find(
                      (s) => s.village_id === v.id && s.resource_id === shipResource,
                    );
                    return (
                      <option key={v.id} value={v.id}>
                        {v.name} (uncommitted: {st?.uncommitted_qty ?? 0})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ship-resource"
                  className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A]"
                >
                  Resource
                </label>
                <select
                  id="ship-resource"
                  disabled={!isNgo}
                  value={shipResource}
                  onChange={(e) => setShipResource(e.target.value)}
                  className="mt-1.5 w-full border border-[#1C231A]/30 bg-white px-3 py-2 text-sm text-[#1C231A] focus:border-[#1C231A] focus:outline-none disabled:bg-[#EBECDA]/45 disabled:opacity-70"
                >
                  {resources.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.unit})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ship-qty"
                  className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A]"
                >
                  Quantity ({resUnit})
                </label>
                <input
                  id="ship-qty"
                  type="number"
                  min={1}
                  disabled={!isNgo}
                  value={shipQty}
                  onChange={(e) => setShipQty(e.target.value)}
                  className="mt-1.5 w-full border border-[#1C231A]/30 bg-white px-3 py-2 font-mono text-sm text-[#1C231A] focus:border-[#1C231A] focus:outline-none disabled:bg-[#EBECDA]/45 disabled:opacity-70"
                />
              </div>

              <div>
                <label
                  htmlFor="ship-eta"
                  className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A]"
                >
                  Estimated Arrival (Optional)
                </label>
                <input
                  id="ship-eta"
                  type="datetime-local"
                  disabled={!isNgo}
                  value={shipEta}
                  onChange={(e) => setShipEta(e.target.value)}
                  className="mt-1.5 w-full border border-[#1C231A]/30 bg-white px-3 py-2 text-sm text-[#1C231A] focus:border-[#1C231A] focus:outline-none disabled:bg-[#EBECDA]/45 disabled:opacity-70"
                />
              </div>
            </div>

            {isNgo && (
              <button
                type="submit"
                disabled={reserving}
                className="w-full bg-[#AEE76E] px-4 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-60"
              >
                {reserving ? 'Checking & reserving…' : 'Reserve Shipment'}
              </button>
            )}
          </form>
        </section>
      </div>
    </div>
  );
}
