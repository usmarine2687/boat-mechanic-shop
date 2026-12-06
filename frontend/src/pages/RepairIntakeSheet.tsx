import { useNavigate } from 'react-router-dom';

function WriteInField({ label, className = '' }: { label: string; className?: string }) {
  return (
    <div className={`intake-field ${className}`}>
      <span>{label}</span>
      <div className="intake-write-line" />
    </div>
  );
}

function CheckboxField({ label, options, className = '' }: { label: string; options: string[]; className?: string }) {
  return (
    <div className={`intake-choice-field ${className}`}>
      <span className="intake-choice-label">{label}</span>
      <div className="intake-options">
        {options.map(option => (
          <span className="intake-option" key={option}>
            <span className="intake-checkbox" aria-hidden="true" />
            {option}
          </span>
        ))}
      </div>
    </div>
  );
}

function WriteInLines({ label, count }: { label: string; count: number }) {
  return (
    <section className="intake-writing-section">
      <h3>{label}</h3>
      {Array.from({ length: count }, (_, index) => (
        <div className="intake-write-line" key={index} />
      ))}
    </section>
  );
}

export default function RepairIntakeSheet() {
  const navigate = useNavigate();

  return (
    <div className="print-page">
      <div className="intake-sheet">
        <div className="intake-actions no-print">
          <button type="button" onClick={() => navigate('/repairs')}>
            Back to Repairs
          </button>
          <button type="button" onClick={() => window.print()}>
            Print Sheet
          </button>
        </div>

        <header className="intake-header">
          <div>
            <h1>Repair Intake Sheet</h1>
            <p>Complete this sheet while inspecting the boat.</p>
          </div>
          <WriteInField label="Date" />
        </header>

        <section className="intake-section">
          <h2>Customer Information</h2>
          <div className="intake-grid">
            <WriteInField label="Customer / Business Name" />
            <CheckboxField label="Customer Type" options={['Individual', 'Business']} />
            <WriteInField label="Phone" />
            <WriteInField label="Email" />
            <WriteInField label="Street Address" className="intake-span-two" />
            <WriteInField label="City" />
            <WriteInField label="State" />
            <WriteInField label="ZIP Code" />
            <WriteInField label="Tax ID (business, if applicable)" />
          </div>
        </section>

        <section className="intake-section">
          <h2>Boat Information</h2>
          <div className="intake-grid">
            <WriteInField label="Boat Type" />
            <WriteInField label="Registration Number" />
            <WriteInField label="Boat Name" />
            <WriteInField label="Year" />
            <WriteInField label="Make" />
            <WriteInField label="Model" />
            <WriteInField label="Primary Color" />
            <WriteInField label="Secondary Color" />
          </div>
        </section>

        <section className="intake-section">
          <h2>Engine Information</h2>
          <div className="intake-grid">
            <CheckboxField label="Engine Type" options={['Outboard', 'Inboard', 'Sterndrive', 'Jet drive']} className="intake-span-two" />
            <WriteInField label="Make" />
            <WriteInField label="Model" />
            <WriteInField label="Serial Number" />
            <WriteInField label="Horsepower" />
            <WriteInField label="Engine Hours" />
          </div>
        </section>

        <WriteInLines label="Requested Repair / Customer Concern" count={4} />
        <WriteInLines label="Additional Notes" count={3} />
      </div>
    </div>
  );
}
