import React, { useCallback, useEffect, useState } from 'react';
import { boatAPI, engineAPI } from '../api';
import type { Boat, BoatCreate, Customer, Engine, EngineCreate } from '../types';

const MAX_ENGINES_PER_BOAT = 8;

interface BoatFormValues {
  registration_number: string;
  name: string;
  boat_type: string;
  make: string;
  model: string;
  primary_color: string;
  secondary_color: string;
  year: string;
  owner_id: string;
}

interface NewEngineFormValues {
  serial_number: string;
  engine_type: string;
  make: string;
  model: string;
  horsepower: string;
}

interface BoatFormModalProps {
  boat?: Boat | null;
  customers: Customer[];
  defaultOwnerId?: number | null;
  onClose: () => void;
  onSaved: (boat: Boat) => void;
  onEngineChanged?: (engine: Engine) => void;
}

const emptyEngineForm: NewEngineFormValues = {
  serial_number: '',
  engine_type: 'INBOARD',
  make: '',
  model: '',
  horsepower: '',
};

function createFormValues(boat?: Boat | null, defaultOwnerId?: number | null): BoatFormValues {
  return {
    registration_number: boat?.registration_number || '',
    name: boat?.name || '',
    boat_type: boat?.boat_type || '',
    make: boat?.make || '',
    model: boat?.model || '',
    primary_color: boat?.primary_color || '',
    secondary_color: boat?.secondary_color || '',
    year: String(boat?.year || new Date().getFullYear()),
    owner_id: boat?.owner_id != null
      ? String(boat.owner_id)
      : defaultOwnerId != null
        ? String(defaultOwnerId)
        : '',
  };
}

function describeEngine(engine: Engine): string {
  return [
    engine.make || 'Unknown make',
    engine.horsepower ? `${engine.horsepower} HP` : null,
    engine.engine_type,
    engine.serial_number,
  ].filter(Boolean).join(' - ');
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export default function BoatFormModal({
  boat,
  customers,
  defaultOwnerId,
  onClose,
  onSaved,
  onEngineChanged,
}: BoatFormModalProps) {
  const [currentBoat, setCurrentBoat] = useState<Boat | null>(boat || null);
  const [formData, setFormData] = useState(() => createFormValues(boat, defaultOwnerId));
  const [engines, setEngines] = useState<Engine[]>([]);
  const [enginesLoading, setEnginesLoading] = useState(true);
  const [selectedEngineIds, setSelectedEngineIds] = useState<number[]>([]);
  const [showNewEngineForm, setShowNewEngineForm] = useState(false);
  const [newEngine, setNewEngine] = useState(emptyEngineForm);
  const [engineMessage, setEngineMessage] = useState<string | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingBoat, setSavingBoat] = useState(false);

  const refreshEngines = useCallback(async () => {
    setEnginesLoading(true);
    try {
      const response = await engineAPI.list();
      setEngines(response.data);
    } finally {
      setEnginesLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshEngines().catch(error => {
      console.error('Error loading engines:', error);
      setEngineError(`Unable to load engine inventory. ${describeError(error)}`);
    });
  }, [refreshEngines]);

  const attachedEngines = engines.filter(engine => engine.current_boat_id === currentBoat?.id);
  const availableEngines = engines.filter(engine =>
    engine.current_boat_id == null && engine.status.toLowerCase() !== 'sold'
  );
  const slotsRemaining = Math.max(0, MAX_ENGINES_PER_BOAT - attachedEngines.length);

  const handleBoatInputChange = (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = event.target;
    setFormData(previous => ({ ...previous, [name]: value }));
  };

  const saveBoat = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaveError(null);
    setSavingBoat(true);
    const payload: BoatCreate = {
      registration_number: formData.registration_number.trim(),
      name: formData.name || null,
      boat_type: formData.boat_type || null,
      make: formData.make || null,
      model: formData.model || null,
      primary_color: formData.primary_color || null,
      secondary_color: formData.secondary_color || null,
      year: formData.year ? Number(formData.year) : null,
      owner_id: formData.owner_id ? Number(formData.owner_id) : null,
    };

    try {
      const response = currentBoat
        ? await boatAPI.update(currentBoat.id, payload)
        : await boatAPI.create(payload);
      setCurrentBoat(response.data);
      onSaved(response.data);
      if (currentBoat) {
        onClose();
      } else {
        setEngineMessage('Boat created. You can now attach or create engines below.');
      }
    } catch (error) {
      console.error('Error saving boat:', error);
      setSaveError(`Unable to save boat. ${describeError(error)}`);
    } finally {
      setSavingBoat(false);
    }
  };

  const handleEngineSelection = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedIds = Array.from(event.target.selectedOptions, option => Number(option.value));
    if (selectedIds.length > slotsRemaining) {
      setEngineError(`This boat can have up to ${MAX_ENGINES_PER_BOAT} engines. Only ${slotsRemaining} more can be attached.`);
      setSelectedEngineIds(selectedIds.slice(0, slotsRemaining));
      return;
    }
    setEngineError(null);
    setSelectedEngineIds(selectedIds);
  };

  const attachSelectedEngines = async () => {
    if (!currentBoat || selectedEngineIds.length === 0 || availableEngines.length === 0) return;

    setEngineError(null);
    setEngineMessage(null);
    let attachedCount = 0;
    try {
      for (const engineId of selectedEngineIds) {
        const response = await engineAPI.update(engineId, { current_boat_id: currentBoat.id });
        attachedCount += 1;
        onEngineChanged?.(response.data);
      }
      setSelectedEngineIds([]);
      setEngineMessage(`${attachedCount} engine${attachedCount === 1 ? '' : 's'} attached.`);
    } catch (error) {
      console.error('Error attaching engines to boat:', error);
      setEngineError(`Could not attach all selected engines. ${attachedCount} attached before the error. ${describeError(error)}`);
    } finally {
      refreshEngines().catch(error => {
        console.error('Error refreshing engine inventory:', error);
        setEngineError(`Unable to refresh engine inventory. ${describeError(error)}`);
      });
    }
  };

  const detachEngine = async (engine: Engine) => {
    setEngineError(null);
    setEngineMessage(null);
    try {
      const response = await engineAPI.update(engine.id, { current_boat_id: null });
      onEngineChanged?.(response.data);
      await refreshEngines();
      setEngineMessage(`${engine.serial_number} detached from this boat.`);
    } catch (error) {
      console.error('Error detaching engine from boat:', error);
      setEngineError(`Unable to detach ${engine.serial_number}. ${describeError(error)}`);
    }
  };

  const createAndAttachEngine = async () => {
    if (!currentBoat || slotsRemaining === 0) return;
    if (!newEngine.serial_number.trim()) {
      setEngineError('Enter an engine serial number before creating it.');
      return;
    }

    const payload: EngineCreate = {
      serial_number: newEngine.serial_number.trim(),
      engine_type: newEngine.engine_type,
      make: newEngine.make || null,
      model: newEngine.model || null,
      horsepower: newEngine.horsepower || null,
      current_boat_id: currentBoat.id,
    };

    setEngineError(null);
    setEngineMessage(null);
    try {
      const response = await engineAPI.create(payload);
      setEngines(previous => [...previous, response.data]);
      onEngineChanged?.(response.data);
      setNewEngine(emptyEngineForm);
      setShowNewEngineForm(false);
      setEngineMessage('Engine created and attached to this boat.');
    } catch (error) {
      console.error('Error creating engine for boat:', error);
      setEngineError(`Unable to create and attach engine. ${describeError(error)}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-gray-900">{currentBoat ? 'Edit Boat' : 'Create New Boat'}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:border-gray-500"
          >
            Close
          </button>
        </div>

        <form onSubmit={saveBoat} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Registration number</label>
              <input
                type="text"
                name="registration_number"
                placeholder="Registration Number"
                value={formData.registration_number}
                onChange={handleBoatInputChange}
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Boat name</label>
              <input
                type="text"
                name="name"
                placeholder="Boat Name"
                value={formData.name}
                onChange={handleBoatInputChange}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Boat type</label>
              <input
                type="text"
                name="boat_type"
                placeholder="Pontoon, cabin cruiser, etc."
                value={formData.boat_type}
                onChange={handleBoatInputChange}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Make</label>
              <input
                type="text"
                name="make"
                placeholder="Make"
                value={formData.make}
                onChange={handleBoatInputChange}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Model</label>
              <input
                type="text"
                name="model"
                placeholder="Model"
                value={formData.model}
                onChange={handleBoatInputChange}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Primary color</label>
              <input
                type="text"
                name="primary_color"
                placeholder="Primary Color"
                value={formData.primary_color}
                onChange={handleBoatInputChange}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Secondary color</label>
              <input
                type="text"
                name="secondary_color"
                placeholder="Secondary Color"
                value={formData.secondary_color}
                onChange={handleBoatInputChange}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Year</label>
              <input
                type="number"
                name="year"
                placeholder="Year"
                value={formData.year}
                onChange={handleBoatInputChange}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Customer</label>
              <select
                name="owner_id"
                value={formData.owner_id}
                onChange={handleBoatInputChange}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
              >
                <option value="">No customer / sold</option>
                {customers.map(customer => (
                  <option key={customer.id} value={customer.id}>{customer.name}</option>
                ))}
              </select>
            </div>
          </div>

          {currentBoat ? (
            <section className="space-y-4 rounded-lg border border-gray-200 p-4 text-gray-100">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-white">Engines on this boat</h3>
                <span className="text-sm text-gray-300">
                  {attachedEngines.length}/{MAX_ENGINES_PER_BOAT}
                </span>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-semibold" htmlFor="boat-engine-selection">
                  Attach unassigned engines
                </label>
                {slotsRemaining === 0 ? (
                  <p className="text-sm text-gray-300">This boat has reached its engine limit.</p>
                ) : enginesLoading ? (
                  <p className="text-sm text-gray-300">Loading engine inventory...</p>
                ) : availableEngines.length === 0 ? (
                  <p className="text-sm text-gray-300">No unassigned engines available.</p>
                ) : (
                  <>
                    <select
                      id="boat-engine-selection"
                      multiple
                      size={Math.min(5, Math.max(2, availableEngines.length))}
                      value={selectedEngineIds.map(String)}
                      onChange={handleEngineSelection}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                    >
                      {availableEngines.map(engine => (
                        <option key={engine.id} value={engine.id}>{describeEngine(engine)}</option>
                      ))}
                    </select>
                    <p className="text-xs text-gray-300">Use Ctrl or Shift to select multiple engines.</p>
                  </>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={attachSelectedEngines}
                    disabled={enginesLoading || slotsRemaining === 0 || availableEngines.length === 0 || selectedEngineIds.length === 0}
                    className="rounded-lg bg-secondary px-4 py-2 text-white hover:bg-opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Attach Selected
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewEngineForm(previous => !previous)}
                    disabled={slotsRemaining === 0 || enginesLoading}
                    className="rounded-lg bg-primary px-4 py-2 text-white hover:bg-opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {showNewEngineForm ? 'Cancel New Engine' : 'Create New Engine'}
                  </button>
                </div>
              </div>

              {showNewEngineForm && slotsRemaining > 0 && (
                <div className="grid grid-cols-1 gap-3 rounded-lg bg-gray-100 p-3 md:grid-cols-2">
                  <input
                    type="text"
                    placeholder="Serial Number"
                    value={newEngine.serial_number}
                    onChange={event => setNewEngine(previous => ({ ...previous, serial_number: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  />
                  <select
                    value={newEngine.engine_type}
                    onChange={event => setNewEngine(previous => ({ ...previous, engine_type: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  >
                    <option value="INBOARD">Inboard</option>
                    <option value="OUTBOARD">Outboard</option>
                    <option value="STERNDRIVE">Sterndrive</option>
                    <option value="PWC">PWC</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Make"
                    value={newEngine.make}
                    onChange={event => setNewEngine(previous => ({ ...previous, make: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  />
                  <input
                    type="text"
                    placeholder="Model"
                    value={newEngine.model}
                    onChange={event => setNewEngine(previous => ({ ...previous, model: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  />
                  <input
                    type="text"
                    placeholder="Horsepower"
                    value={newEngine.horsepower}
                    onChange={event => setNewEngine(previous => ({ ...previous, horsepower: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 md:col-span-2"
                  />
                  <button
                    type="button"
                    onClick={createAndAttachEngine}
                    className="rounded-lg bg-secondary px-4 py-2 text-white hover:bg-opacity-90 md:col-span-2"
                  >
                    Create and Attach Engine
                  </button>
                </div>
              )}

              {attachedEngines.length > 0 ? (
                <ul className="space-y-2">
                  {attachedEngines.map(engine => (
                    <li key={engine.id} className="flex items-center justify-between gap-3 rounded-lg border border-gray-700 bg-gray-800 px-3 py-2">
                      <span className="text-sm font-medium text-gray-100">{describeEngine(engine)}</span>
                      <button
                        type="button"
                        onClick={() => detachEngine(engine)}
                        className="rounded-md border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:border-red-500 hover:text-red-600"
                      >
                        Detach
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-gray-300">No engines are attached yet.</p>
              )}

              {engineMessage && <p className="text-sm text-green-300" role="status">{engineMessage}</p>}
              {engineError && <p className="text-sm text-red-300" role="alert">{engineError}</p>}
            </section>
          ) : (
            <p className="text-sm text-gray-300">Save the boat first, then attach or create its engines.</p>
          )}

          {saveError && <p className="text-sm text-red-700" role="alert">{saveError}</p>}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:border-gray-500"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingBoat}
              className="rounded-lg bg-primary px-5 py-2 font-semibold text-white hover:bg-opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingBoat ? 'Saving...' : currentBoat ? 'Save Boat' : 'Create Boat'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
