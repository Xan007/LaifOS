import './settings.css';
export function PreferenceSwitch({ label, on, toggle }: { label: string; on: boolean; toggle: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={toggle} className="preference-switch">
      {label}
      <span aria-hidden />
    </button>
  );
}
