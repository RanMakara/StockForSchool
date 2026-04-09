import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Edit, FileDown, Plus } from "lucide-react";
import Button from "./Button";
import Card, { CardBody, CardHeader } from "./Card";
import Input from "./Input";
import Select from "./Select";
import Badge from "./Badge";
import Table from "./Table";
import ConfirmDialog from "./ConfirmDialog";
import EmptyState from "./EmptyState";
import Breadcrumb from "./Breadcrumb";
import { formatDateTime, normalizeText, toTitleCase } from "../../utils/helpers";
import useDebounce from "../../hooks/useDebounce";
import { useApp } from "../../context/AppContext";
import { validateImageFile, required, isEmail, isNumber } from "../../utils/validators";

function getFieldError(field, value, values) {
  if (field.required && !required(value)) return `${field.label} is required.`;
  if (field.type === "email" && value && !isEmail(value)) return "Please enter a valid email address.";
  if ((field.type === "number" || field.type === "range") && value !== "" && !isNumber(value)) return "Please enter a valid number.";
  if (field.min !== undefined && Number(value) < Number(field.min)) return `${field.label} must be at least ${field.min}.`;
  if (field.max !== undefined && Number(value) > Number(field.max)) return `${field.label} must not exceed ${field.max}.`;
  if (field.match && value !== values[field.match]) return `${field.label} does not match.`;
  return "";
}

function renderField(field, value, onChange, error, optionsLookup) {
  const commonProps = {
    name: field.name,
    value: value ?? "",
    onChange,
    required: field.required,
    placeholder: field.placeholder,
    helperText: field.helperText,
    error,
  };

  switch (field.type) {
    case "textarea":
      return (
        <label className="block">
          {field.label && <span className="mb-1.5 block text-sm font-medium text-slate-700">{field.label}</span>}
          <textarea
            rows={field.rows || 4}
            {...commonProps}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
          {error && <span className="text-xs text-rose-600">{error}</span>}
        </label>
      );

    case "select":
      return (
        <Select label={field.label} error={error} {...commonProps}>
          <option value="">Select {field.label}</option>
          {(field.options || []).map((opt) => (
            <option key={opt.value || opt} value={opt.value || opt}>
              {opt.label || opt}
            </option>
          ))}
        </Select>
      );

    default:
      return <Input type={field.type || "text"} label={field.label} {...commonProps} />;
  }
}

export default function CrudPage({ config, mode = "list" }) {
  const app = useApp();
  const navigate = useNavigate();
  const params = useParams();

  // ✅ FIX: memoized collection
  const collection = useMemo(() => {
    return app.appData?.[config.collection] || [];
  }, [app.appData, config.collection]);

  const recordId = params.id;
  const editingRecord = recordId ? collection.find((i) => i.id === recordId) : null;

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [formValues, setFormValues] = useState({});
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // ✅ FIX useEffect deps
  useEffect(() => {
    if (mode === "form") {
      setFormValues(config.getInitialValues ? config.getInitialValues(editingRecord, app) : {});
      setFormErrors({});
    }
  }, [mode, editingRecord, config, app]);

  // ✅ rows
  const rows = useMemo(() => {
    let result = [...collection];

    if (debouncedSearch) {
      const q = normalizeText(debouncedSearch);
      result = result.filter((row) =>
        (config.searchFields || []).some((f) =>
          normalizeText(row[f]).includes(q)
        )
      );
    }

    return result;
  }, [collection, debouncedSearch, config.searchFields]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const errors = {};
    (config.fields || []).forEach((f) => {
      const err = getFieldError(f, formValues[f.name], formValues);
      if (err) errors[f.name] = err;
    });

    setFormErrors(errors);
    if (Object.keys(errors).length) return;

    setSaving(true);
    await config.save(formValues, editingRecord, app);
    setSaving(false);

    navigate(config.basePath);
  };

  // ================= LIST =================
  if (mode === "list") {
    return (
      <>
        <Breadcrumb items={[
          { label: "Dashboard", to: "/" },
          { label: config.pluralLabel, active: true }
        ]} />

        <div className="flex justify-between mb-4">
          <h2 className="text-xl font-bold">{config.pluralLabel}</h2>
          <Button icon={Plus} onClick={() => navigate(`${config.basePath}/new`)}>
            Add
          </Button>
        </div>

        <Input
          placeholder="Search..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <Table
          columns={config.columns}
          data={rows}
          onEdit={(row) => navigate(`${config.basePath}/${row.id}/edit`)}
          onDelete={(row) => setDeleteTarget(row)}
        />

        <ConfirmDialog
          open={!!deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => config.remove(deleteTarget.id, app)}
        />
      </>
    );
  }

  // ================= FORM =================
  if (mode === "form") {
    return (
      <form onSubmit={handleSubmit} className="space-y-4">
        {(config.fields || []).map((f) => (
          <div key={f.name}>
            {renderField(
              f,
              formValues[f.name],
              (e) => setFormValues({ ...formValues, [f.name]: e.target.value }),
              formErrors[f.name],
              app
            )}
          </div>
        ))}

        <div className="flex gap-2">
          <Button type="button" onClick={() => navigate(config.basePath)}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save
          </Button>
        </div>
      </form>
    );
  }

  // ================= DETAIL =================
  return (
    <Card>
      <CardHeader>
        <h2>{config.singularLabel}</h2>
      </CardHeader>
      <CardBody>
        <p>ID: {editingRecord?.id}</p>
        <p>Created: {formatDateTime(editingRecord?.createdAt)}</p>
        <Badge>{editingRecord?.status}</Badge>

        <Button onClick={() => navigate(config.basePath)} icon={ArrowLeft}>
          Back
        </Button>
        <Button onClick={() => navigate(`${config.basePath}/${editingRecord.id}/edit`)} icon={Edit}>
          Edit
        </Button>
        <Button onClick={() => window.print()} icon={FileDown}>
          Print
        </Button>
      </CardBody>
    </Card>
  );
}