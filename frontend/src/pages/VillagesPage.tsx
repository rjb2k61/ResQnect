import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useReliefData } from '../hooks/useReliefData';
import { ErrorAlert } from '../components/ui/ErrorAlert';
import { StatusBadge } from '../components/ui/StatusBadge';

export function VillagesPage() {
  const { profile } = useAuth();
  const {
    villages,
    statuses,
    shipments,
    transfers,
    selectedResource,
    updateRequirements,
    confirmDelivery,
    confirmTransfer,
    pushToast,
  } = useReliefData();

  const isRep = profile?.role === 'village_rep';
  const canEditAny = profile?.role === 'government';
  const defaultVillageId =
    isRep && profile.village_id ? profile.village_id : villages[0]?.id ?? 'village-c';

  const [villageId, setVillageId] = useState(defaultVillageId);
  const [requiredQty, setRequiredQty] = useState('0');
  const [availableQty, setAvailableQty] = useState('0');
  const [affectedPop, setAffectedPop] = useState('0');
  const [severity, setSeverity] = useState('0.5');
  const [vulnerability, setVulnerability] = useState('0.5');
  const [accessible, setAccessible] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isRep && profile?.village_id) {
      setVillageId(profile.village_id);
    } else if (!isRep && villages.length > 0 && !villages.some((v) => v.id === villageId)) {
      setVillageId(villages[0].id);
    }
  }, [isRep, profile?.village_id, villageId, villages]);

  const currentVillage = villages.find((v) => v.id === villageId);
  const currentStatus = statuses.find(
    (s) => s.village_id === villageId && s.resource_id === selectedResource,
  );

  useEffect(() => {
    if (currentVillage) {
      setAffectedPop(String(currentVillage.affected_population));
      setSeverity(String(currentVillage.severity));
      setVulnerability(String(currentVillage.vulnerability));
      setAccessible(currentVillage.accessible);
    }
    if (currentStatus) {
      setRequiredQty(String(currentStatus.required_qty));
      setAvailableQty(String(currentStatus.available_qty));
    } else {
      setRequiredQty('0');
      setAvailableQty('0');
    }
  }, [currentVillage, currentStatus]);

  const canEditSelected = canEditAny || (isRep && profile?.village_id === villageId);

  const pendingDeliveries = shipments.filter(
    (s) => s.village_id === villageId && s.status === 'dispatched',
  );
  const pendingTransfers = transfers.filter(
    (t) => t.destination_village_id === villageId && t.status === 'approved',
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const req = Number(requiredQty);
    const avail = Number(availableQty);
    const aff = Number(affectedPop);
    const sev = Number(severity);
    const vul = Number(vulnerability);

    if (!Number.isInteger(req) || req < 0 || !Number.isInteger(avail) || avail < 0) {
      setError('Required and available quantities must be non-negative whole numbers.');
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    if (!Number.isInteger(aff) || aff < 0) {
      setError('Affected population must be a non-negative whole number.');
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    if (Number.isNaN(sev) || sev < 0 || sev > 1 || Number.isNaN(vul) || vul < 0 || vul > 1) {
      setError('Severity and vulnerability must be between 0 and 1.');
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }

    setSubmitting(true);
    try {
      await updateRequirements(villageId, {
        resource_id: selectedResource,
        required_qty: req,
        available_qty: avail,
        affected_population: aff,
        severity: sev,
        vulnerability: vul,
        accessible,
      });
      pushToast({
        tone: 'success',
        title: `${currentVillage?.name ?? villageId} updated`,
        description: `${selectedResource} requirements saved.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save village requirements.');
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmShipment(shipmentId: number) {
    setBusyId(`ship-${shipmentId}`);
    try {
      await confirmDelivery(shipmentId);
      pushToast({
        tone: 'success',
        title: `Delivery #${shipmentId} verified`,
        description: 'Incoming stock moved into verified available village inventory.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Verification failed',
        description: err instanceof Error ? err.message : 'Unable to confirm delivery.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmTransfer(transferId: number) {
    setBusyId(`tr-${transferId}`);
    try {
      await confirmTransfer(transferId);
      pushToast({
        tone: 'success',
        title: `Transfer #${transferId} confirmed`,
        description: 'Redistributed stock added to village available inventory.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Confirmation failed',
        description: err instanceof Error ? err.message : 'Unable to confirm transfer.',
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <section className="xl:col-span-2 border border-[#1C231A]/20 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1C231A]/15 pb-4">
          <div>
            <h2 className="font-display text-2xl font-medium uppercase leading-none text-[#141310]">
              Village Need & Vulnerability ({selectedResource})
            </h2>
            <p className="mt-1.5 text-xs text-[#5C635A]">
              Incoming stock is read-only and controlled atomically by shipment/transfer RPCs.
            </p>
          </div>

          <select
            aria-label="Select village"
            value={villageId}
            disabled={isRep}
            onChange={(e) => setVillageId(e.target.value)}
            className="border border-[#1C231A]/30 bg-white px-3 py-2 text-xs font-medium text-[#1C231A] focus:border-[#1C231A] focus:outline-none disabled:opacity-70"
          >
            {villages.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} (Pop. {v.population.toLocaleString()})
              </option>
            ))}
          </select>
        </div>

        {!canEditSelected && (
          <div className="mt-4 flex items-center gap-2 border border-[#1C231A]/20 bg-[#EBECDA] px-3.5 py-2.5 text-xs text-[#1C231A]">
            <Lock className="h-4 w-4 text-[#5C635A]" aria-hidden="true" />
            Read-only view. Only the assigned village representative or government control can edit
            this village.
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <ErrorAlert ref={errorRef} title="Validation or permission error" message={error} />

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="v-req"
                className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A]"
              >
                Required ({currentStatus?.unit ?? selectedResource})
              </label>
              <input
                id="v-req"
                type="number"
                min={0}
                disabled={!canEditSelected}
                value={requiredQty}
                onChange={(e) => setRequiredQty(e.target.value)}
                className="mt-1.5 w-full border border-[#1C231A]/30 bg-white px-3 py-2 font-mono text-sm text-[#1C231A] focus:border-[#1C231A] focus:outline-none disabled:bg-[#EBECDA]/45 disabled:opacity-70"
              />
            </div>

            <div>
              <label
                htmlFor="v-avail"
                className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A]"
              >
                Available Locally
              </label>
              <input
                id="v-avail"
                type="number"
                min={0}
                disabled={!canEditSelected}
                value={availableQty}
                onChange={(e) => setAvailableQty(e.target.value)}
                className="mt-1.5 w-full border border-[#1C231A]/30 bg-white px-3 py-2 font-mono text-sm text-[#1C231A] focus:border-[#1C231A] focus:outline-none disabled:bg-[#EBECDA]/45 disabled:opacity-70"
              />
            </div>

            <div>
              <label
                htmlFor="v-inc"
                className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#5C635A]"
              >
                Incoming (Locked)
              </label>
              <input
                id="v-inc"
                type="text"
                readOnly
                value={String(currentStatus?.incoming_qty ?? 0)}
                className="mt-1.5 w-full border border-[#1C231A]/20 bg-[#EBECDA] px-3 py-2 font-mono text-sm font-medium text-[#1C231A]"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="v-aff"
                className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A]"
              >
                Affected Pop. (Max {currentVillage?.population ?? 0})
              </label>
              <input
                id="v-aff"
                type="number"
                min={0}
                disabled={!canEditSelected}
                value={affectedPop}
                onChange={(e) => setAffectedPop(e.target.value)}
                className="mt-1.5 w-full border border-[#1C231A]/30 bg-white px-3 py-2 font-mono text-sm text-[#1C231A] focus:border-[#1C231A] focus:outline-none disabled:bg-[#EBECDA]/45 disabled:opacity-70"
              />
            </div>

            <div>
              <label
                htmlFor="v-sev"
                className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A]"
              >
                Disaster Severity (0–1)
              </label>
              <input
                id="v-sev"
                type="number"
                min={0}
                max={1}
                step={0.05}
                disabled={!canEditSelected}
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="mt-1.5 w-full border border-[#1C231A]/30 bg-white px-3 py-2 font-mono text-sm text-[#1C231A] focus:border-[#1C231A] focus:outline-none disabled:bg-[#EBECDA]/45 disabled:opacity-70"
              />
            </div>

            <div>
              <label
                htmlFor="v-vul"
                className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#1C231A]"
              >
                Vulnerability (0–1)
              </label>
              <input
                id="v-vul"
                type="number"
                min={0}
                max={1}
                step={0.05}
                disabled={!canEditSelected}
                value={vulnerability}
                onChange={(e) => setVulnerability(e.target.value)}
                className="mt-1.5 w-full border border-[#1C231A]/30 bg-white px-3 py-2 font-mono text-sm text-[#1C231A] focus:border-[#1C231A] focus:outline-none disabled:bg-[#EBECDA]/45 disabled:opacity-70"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs font-medium text-[#1C231A]">
            <input
              type="checkbox"
              disabled={!canEditSelected}
              checked={accessible}
              onChange={(e) => setAccessible(e.target.checked)}
              className="h-4 w-4 accent-[#1C231A]"
            />
            Road accessible for relief vehicles (uncheck to exclude from optimizer routes)
          </label>

          {canEditSelected && (
            <div className="border-t border-[#1C231A]/15 pt-4">
              <button
                type="submit"
                disabled={submitting}
                className="bg-[#AEE76E] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-60"
              >
                {submitting ? 'Saving…' : 'Save Village Update'}
              </button>
            </div>
          )}
        </form>
      </section>

      <aside className="space-y-4 border border-[#1C231A]/20 bg-white p-6">
        <div className="border-b border-[#1C231A]/15 pb-3">
          <h2 className="font-display text-xl font-medium uppercase leading-none text-[#141310]">
            Delivery Verification
          </h2>
          <p className="mt-1.5 text-xs text-[#5C635A]">
            Confirming receipt moves incoming stock into available supplies.
          </p>
        </div>

        {pendingDeliveries.length === 0 && pendingTransfers.length === 0 ? (
          <p className="border border-[#1C231A]/15 bg-[#EBECDA]/50 p-4 text-xs text-[#5C635A]">
            No dispatched shipments or approved transfers awaiting confirmation for{' '}
            {currentVillage?.name ?? villageId}.
          </p>
        ) : (
          <div className="space-y-3">
            {pendingDeliveries.map((s) => (
              <div
                key={`ship-${s.id}`}
                className="space-y-2.5 border border-[#1C231A]/20 bg-[#EBECDA]/35 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[#1C231A]">Shipment #{s.id}</span>
                  <StatusBadge status={s.status} />
                </div>
                <p className="text-[#1C231A]">
                  {s.ngo_id} • <span className="font-mono font-semibold">{s.quantity}</span>{' '}
                  {s.resource_id}
                </p>
                {isRep && profile?.village_id === villageId && (
                  <button
                    type="button"
                    disabled={busyId === `ship-${s.id}`}
                    onClick={() => handleConfirmShipment(s.id)}
                    className="inline-flex w-full items-center justify-center gap-1.5 bg-[#AEE76E] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {busyId === `ship-${s.id}` ? 'Confirming…' : 'Confirm Delivery'}
                  </button>
                )}
              </div>
            ))}

            {pendingTransfers.map((t) => (
              <div
                key={`tr-${t.id}`}
                className="space-y-2.5 border border-[#1C231A]/20 bg-[#EBECDA]/35 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[#1C231A]">Transfer #{t.id}</span>
                  <StatusBadge status={t.status} />
                </div>
                <p className="text-[#1C231A]">
                  From {t.source_village_id} •{' '}
                  <span className="font-mono font-semibold">{t.quantity}</span> {t.resource_id}
                </p>
                {(canEditAny || (isRep && profile?.village_id === villageId)) && (
                  <button
                    type="button"
                    disabled={busyId === `tr-${t.id}`}
                    onClick={() => handleConfirmTransfer(t.id)}
                    className="inline-flex w-full items-center justify-center gap-1.5 bg-[#AEE76E] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#1C231A] transition-colors hover:bg-[#1C231A] hover:text-white disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {busyId === `tr-${t.id}` ? 'Confirming…' : 'Confirm Transfer Receipt'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}
