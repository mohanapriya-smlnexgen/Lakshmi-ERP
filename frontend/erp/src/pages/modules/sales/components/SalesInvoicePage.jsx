
import React, { useEffect, useMemo, useState } from "react";
import api from "../../../../services/api";
import {
  ArrowLeft,
  FileText,
  Plus,
  Trash2,
  Loader2,
  Package,
  RefreshCw,
  CheckCircle,
  Search,
} from "lucide-react";
import dayjs from "dayjs";
import { useNavigate } from "react-router-dom";

// --------------------------------------------------
// API ROUTES
// --------------------------------------------------
// Customer / Item list routes உங்கள் urls.py-க்கு ஏற்ப
// தேவைப்பட்டால் இங்கே மட்டும் மாற்றவும்.
const API = {
  invoices: "/sale/invoices/",
  customers: "/sale/customers/",
  items: "/inventory/items/",
  stock: (itemId) => `/sale/invoices/stock/?item_id=${itemId}`,
  createInvoice: "/sale/invoices/",
  approveInvoice: (id) => `/sale/invoices/${id}/approve/`,
};

const today = dayjs().format("YYYY-MM-DD");

const emptyInvoiceItem = () => ({
  item: "",
  quantity: "",
  rate: "",
  gst_rate: 0,
  stock: null,
  loadingStock: false,
});

const getArray = (response) => {
  const data = response?.data;

  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.data)) return data.data;

  return [];
};

const formatCurrency = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const getErrorMessage = (error) => {
  const data = error?.response?.data;

  if (typeof data === "string") return data;
  if (data?.detail) return data.detail;
  if (data?.error) return data.error;

  if (data && typeof data === "object") {
    return Object.entries(data)
      .map(([key, value]) => {
        const message = Array.isArray(value)
          ? value.join(", ")
          : String(value);

        return `${key}: ${message}`;
      })
      .join("\n");
  }

  return error?.message || "Something went wrong";
};

export default function SalesInvoicePage() {
  const navigate = useNavigate();

  const [invoices, setInvoices] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [items, setItems] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [issuingId, setIssuingId] = useState(null);

  const [customerSearch, setCustomerSearch] = useState("");
  const [itemSearch, setItemSearch] = useState("");
  const [invoiceSearch, setInvoiceSearch] = useState("");

  const [customer, setCustomer] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(today);
  const [dueDate, setDueDate] = useState(
    dayjs().add(30, "day").format("YYYY-MM-DD")
  );

  const [invoiceItems, setInvoiceItems] = useState([
    emptyInvoiceItem(),
  ]);

  const [invoiceFilter, setInvoiceFilter] = useState("all");

  // --------------------------------------------------
  // LOAD DATA
  // --------------------------------------------------

  const fetchData = async () => {
    setLoading(true);

    try {
      const [invoiceRes, customerRes, itemRes] = await Promise.all([
        api.get(API.invoices),
        api.get(API.customers),
        api.get(API.items),
      ]);

      setInvoices(getArray(invoiceRes));
      setCustomers(getArray(customerRes));
      setItems(getArray(itemRes));
    } catch (error) {
      console.error("Sales invoice loading error:", error);
      alert(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // --------------------------------------------------
  // CUSTOMER SEARCH
  // --------------------------------------------------

  const filteredCustomers = useMemo(() => {
    const search = customerSearch.toLowerCase().trim();

    if (!search) return customers;

    return customers.filter((c) =>
      String(c.full_name || c.name || c.company || "")
        .toLowerCase()
        .includes(search)
    );
  }, [customers, customerSearch]);

  // --------------------------------------------------
  // ITEM SEARCH
  // --------------------------------------------------

  const filteredItems = useMemo(() => {
    const search = itemSearch.toLowerCase().trim();

    if (!search) return items;

    return items.filter((item) => {
      const name = String(item.name || item.item_name || "").toLowerCase();
      const code = String(item.code || item.item_code || "").toLowerCase();

      return name.includes(search) || code.includes(search);
    });
  }, [items, itemSearch]);

  // --------------------------------------------------
  // GET ITEM DEPARTMENT-WISE STOCK
  // --------------------------------------------------

  const loadItemStock = async (rowIndex, itemId) => {
    if (!itemId) return;

    setInvoiceItems((previous) =>
      previous.map((row, index) =>
        index === rowIndex
          ? { ...row, loadingStock: true, stock: null }
          : row
      )
    );

    try {
      const response = await api.get(API.stock(itemId));
      const data = response.data || {};

      const departmentStock = Array.isArray(data.department_stock)
        ? data.department_stock
        : [];

      const availableQty = Number(
        data.available_qty ??
        departmentStock.reduce(
          (sum, department) =>
            sum + Number(department.available_qty || 0),
          0
        )
      );

      setInvoiceItems((previous) =>
        previous.map((row, index) =>
          index === rowIndex
            ? {
                ...row,
                stock: {
                  available_qty: availableQty,
                  department_stock: departmentStock,
                },
                loadingStock: false,
              }
            : row
        )
      );
    } catch (error) {
      console.error("Item stock loading error:", error);

      setInvoiceItems((previous) =>
        previous.map((row, index) =>
          index === rowIndex
            ? { ...row, stock: null, loadingStock: false }
            : row
        )
      );

      alert(
        `Unable to load stock for selected item.\n${getErrorMessage(error)}`
      );
    }
  };

  // --------------------------------------------------
  // ITEM ROW HANDLERS
  // --------------------------------------------------

  const addItemRow = () => {
    setInvoiceItems((previous) => [
      ...previous,
      emptyInvoiceItem(),
    ]);
  };

  const removeItemRow = (index) => {
    setInvoiceItems((previous) => {
      if (previous.length === 1) return previous;

      return previous.filter((_, rowIndex) => rowIndex !== index);
    });
  };

  const updateItemField = (index, field, value) => {
    setInvoiceItems((previous) =>
      previous.map((row, rowIndex) =>
        rowIndex === index
          ? { ...row, [field]: value }
          : row
      )
    );
  };

  const handleItemChange = (index, itemId) => {
    const selectedItem = items.find(
      (item) => String(item.id) === String(itemId)
    );

    setInvoiceItems((previous) =>
      previous.map((row, rowIndex) =>
        rowIndex === index
          ? {
              ...emptyInvoiceItem(),
              item: itemId,
              rate:
                selectedItem?.selling_price ??
                selectedItem?.sale_price ??
                selectedItem?.rate ??
                "",
            }
          : row
      )
    );

    if (itemId) {
      loadItemStock(index, itemId);
    }
  };

  // --------------------------------------------------
  // CALCULATIONS
  // --------------------------------------------------

  const calculatedItems = useMemo(() => {
    return invoiceItems.map((row) => {
      const quantity = Number(row.quantity || 0);
      const rate = Number(row.rate || 0);
      const gstRate = Number(row.gst_rate || 0);

      const taxable = quantity * rate;
      const gstAmount = taxable * (gstRate / 100);
      const total = taxable + gstAmount;

      return {
        ...row,
        taxable,
        gstAmount,
        total,
      };
    });
  }, [invoiceItems]);

  const totals = useMemo(() => {
    return calculatedItems.reduce(
      (result, row) => ({
        taxable: result.taxable + row.taxable,
        gst: result.gst + row.gstAmount,
        grand: result.grand + row.total,
      }),
      { taxable: 0, gst: 0, grand: 0 }
    );
  }, [calculatedItems]);

  // --------------------------------------------------
  // VALIDATION
  // --------------------------------------------------

  const validateInvoice = () => {
    if (!customer) {
      alert("Please select a customer.");
      return false;
    }

    if (!invoiceDate) {
      alert("Please select invoice date.");
      return false;
    }

    if (dueDate && dueDate < invoiceDate) {
      alert("Due date cannot be earlier than invoice date.");
      return false;
    }

    const selectedRows = invoiceItems.filter((row) => row.item);

    if (selectedRows.length === 0) {
      alert("Please add at least one item.");
      return false;
    }

    const itemIds = selectedRows.map((row) => String(row.item));

    if (new Set(itemIds).size !== itemIds.length) {
      alert("Same item cannot be added more than once.");
      return false;
    }

    for (let index = 0; index < selectedRows.length; index++) {
      const row = selectedRows[index];
      const quantity = Number(row.quantity);
      const rate = Number(row.rate);

      if (!Number.isFinite(quantity) || quantity <= 0) {
        alert(`Please enter a valid quantity in item ${index + 1}.`);
        return false;
      }

      if (!Number.isFinite(rate) || rate < 0) {
        alert(`Please enter a valid rate in item ${index + 1}.`);
        return false;
      }

      if (row.loadingStock || !row.stock) {
        alert(`Stock is not loaded for item ${index + 1}.`);
        return false;
      }

      if (quantity > Number(row.stock.available_qty || 0)) {
        alert(
          `Insufficient stock for item ${index + 1}.\nAvailable: ${row.stock.available_qty}\nRequested: ${quantity}`
        );
        return false;
      }
    }

    return true;
  };

  // --------------------------------------------------
  // CREATE DIRECT SALES INVOICE
  // --------------------------------------------------

  const createInvoice = async () => {
    if (saving) return;
    if (!validateInvoice()) return;

    const payload = {
      customer: Number(customer),
      invoice_date: invoiceDate,
      due_date: dueDate || null,
      items: invoiceItems
        .filter((row) => row.item)
        .map((row) => ({
          item: Number(row.item),
          quantity: Number(row.quantity),
          rate: Number(row.rate),
          gst_rate: Number(row.gst_rate || 0),
        })),
    };

    setSaving(true);

    try {
      await api.post(API.createInvoice, payload);

      alert("Sales Invoice created successfully as Draft.");

      setCustomer("");
      setCustomerSearch("");
      setItemSearch("");
      setInvoiceDate(today);
      setDueDate(dayjs().add(30, "day").format("YYYY-MM-DD"));
      setInvoiceItems([emptyInvoiceItem()]);

      await fetchData();
    } catch (error) {
      console.error("Invoice creation error:", error);
      alert(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  // --------------------------------------------------
  // ISSUE INVOICE
  // --------------------------------------------------

  const issueInvoice = async (invoice) => {
    if (issuingId) return;

    const confirmed = window.confirm(
      `Are you sure you want to issue invoice ${invoice.invoice_number || invoice.id}?\n\nStock will be deducted from available departments.`
    );

    if (!confirmed) return;

    setIssuingId(invoice.id);

    try {
      await api.post(API.approveInvoice(invoice.id));

      alert("Invoice issued successfully. Stock deduction completed.");

      await fetchData();
    } catch (error) {
      console.error("Invoice issue error:", error);
      alert(getErrorMessage(error));
    } finally {
      setIssuingId(null);
    }
  };

  // --------------------------------------------------
  // INVOICE FILTER
  // --------------------------------------------------

  const filteredInvoices = useMemo(() => {
    return invoices.filter((invoice) => {
      const search = invoiceSearch.toLowerCase().trim();

      const invoiceNumber = String(
        invoice.invoice_number || invoice.id || ""
      ).toLowerCase();

      const customerName = String(
        invoice.customer_name ||
        invoice.customer?.full_name ||
        invoice.customer?.name ||
        ""
      ).toLowerCase();

      const matchesSearch =
        !search ||
        invoiceNumber.includes(search) ||
        customerName.includes(search);

      const status = String(invoice.status || "").toLowerCase();

      const matchesStatus =
        invoiceFilter === "all" ||
        status === invoiceFilter;

      return matchesSearch && matchesStatus;
    });
  }, [invoices, invoiceSearch, invoiceFilter]);

  const totalInvoiceAmount = invoices.reduce(
    (sum, invoice) =>
      sum + Number(invoice.grand_total || invoice.total_amount || 0),
    0
  );

  const draftCount = invoices.filter(
    (invoice) => invoice.status === "draft"
  ).length;

  const issuedCount = invoices.filter(
    (invoice) =>
      ["issued", "paid", "partial"].includes(
        String(invoice.status || "").toLowerCase()
      )
  ).length;

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6">
      <div className="max-w-7xl mx-auto space-y-7">

        {/* HEADER */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-blue-600/20 rounded-xl">
              <FileText className="w-9 h-9 text-blue-400" />
            </div>

            <div>
              <h1 className="text-2xl md:text-3xl font-bold">
                Sales Invoice Management
              </h1>
              <p className="text-slate-400 mt-1">
                Create invoices directly and manage stock deduction.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => navigate(-1)}
              className="flex items-center gap-2 px-4 py-3 bg-slate-800 hover:bg-slate-700 rounded-xl"
            >
              <ArrowLeft size={18} />
              Back
            </button>

            <button
              onClick={fetchData}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 rounded-xl"
            >
              <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>

            <button
              onClick={() => navigate("/sales-invoice-list")}
              className="flex items-center gap-2 px-4 py-3 bg-indigo-600 hover:bg-indigo-700 rounded-xl"
            >
              <FileText size={18} />
              View All
            </button>
          </div>
        </div>

        {/* SUMMARY */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SummaryCard
            title="Total Invoices"
            value={invoices.length}
            color="text-blue-400"
          />

          <SummaryCard
            title="Draft Invoices"
            value={draftCount}
            color="text-orange-400"
          />

          <SummaryCard
            title="Issued / Paid"
            value={issuedCount}
            color="text-green-400"
          />

          <SummaryCard
            title="Total Invoice Value"
            value={`₹${formatCurrency(totalInvoiceAmount)}`}
            color="text-cyan-400"
          />
        </div>

        {/* CREATE INVOICE */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-5 md:p-6 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-600/20 rounded-lg">
                <Plus className="text-blue-400" />
              </div>

              <div>
                <h2 className="text-xl font-bold">
                  Create New Sales Invoice
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  Select customer, add products and check available stock.
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 md:p-6 space-y-6">

            {/* CUSTOMER AND DATES */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <label className="block text-sm text-slate-300 mb-2">
                  Customer <span className="text-red-400">*</span>
                </label>

                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search customer..."
                  className="w-full mb-2 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 outline-none focus:border-blue-500"
                />

                <select
                  value={customer}
                  onChange={(e) => setCustomer(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-3 outline-none focus:border-blue-500"
                >
                  <option value="">Select Customer</option>

                  {filteredCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name || c.name || c.company || `Customer ${c.id}`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm text-slate-300 mb-2">
                  Invoice Date
                </label>

                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-3 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm text-slate-300 mb-2">
                  Due Date
                </label>

                <input
                  type="date"
                  min={invoiceDate}
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-3 outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {/* ITEMS */}
            <div className="border border-slate-800 rounded-xl overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 bg-slate-950">
                <div>
                  <h3 className="font-semibold text-lg">
                    Invoice Items
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Available stock is checked before creating the invoice.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={addItemRow}
                  className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm"
                >
                  <Plus size={17} />
                  Add Item
                </button>
              </div>

              <div className="p-4 space-y-5">
                {calculatedItems.map((row, index) => {
                  const available = Number(
                    row.stock?.available_qty || 0
                  );

                  const quantity = Number(row.quantity || 0);

                  const insufficient =
                    row.item &&
                    row.stock &&
                    quantity > available;

                  return (
                    <div
                      key={index}
                      className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="font-semibold text-blue-300">
                          Item {index + 1}
                        </h4>

                        <button
                          type="button"
                          onClick={() => removeItemRow(index)}
                          disabled={invoiceItems.length === 1}
                          className="p-2 text-red-400 hover:bg-red-500/10 rounded-lg disabled:opacity-30"
                          title="Remove item"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                        <div className="xl:col-span-2">
                          <label className="block text-xs text-slate-400 mb-2">
                            Search Item
                          </label>

                          <div className="relative mb-2">
                            <Search
                              size={16}
                              className="absolute left-3 top-3 text-slate-500"
                            />
                            <input
                              value={index === 0 ? itemSearch : undefined}
                              onChange={(e) => setItemSearch(e.target.value)}
                              placeholder="Search item name or code..."
                              className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-9 pr-3 py-2.5 outline-none focus:border-blue-500"
                            />
                          </div>

                          <select
                            value={row.item}
                            onChange={(e) =>
                              handleItemChange(index, e.target.value)
                            }
                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-3 outline-none focus:border-blue-500"
                          >
                            <option value="">Select Item</option>

                            {filteredItems.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.name || item.item_name}
                                {item.code ? ` (${item.code})` : ""}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs text-slate-400 mb-2">
                            Quantity
                          </label>

                          <input
                            type="number"
                            min="0"
                            step="0.001"
                            value={row.quantity}
                            onChange={(e) =>
                              updateItemField(
                                index,
                                "quantity",
                                e.target.value
                              )
                            }
                            placeholder="Enter quantity"
                            className={`w-full bg-slate-800 border rounded-lg px-3 py-3 outline-none ${
                              insufficient
                                ? "border-red-500"
                                : "border-slate-700 focus:border-blue-500"
                            }`}
                          />
                        </div>

                        <div>
                          <label className="block text-xs text-slate-400 mb-2">
                            Rate (₹)
                          </label>

                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.rate}
                            onChange={(e) =>
                              updateItemField(
                                index,
                                "rate",
                                e.target.value
                              )
                            }
                            placeholder="Enter rate"
                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-3 outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>

                      {/* STOCK DETAILS */}
                      {row.item && (
                        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                          {row.loadingStock ? (
                            <div className="flex items-center gap-2 text-blue-300">
                              <Loader2 size={17} className="animate-spin" />
                              Loading department stock...
                            </div>
                          ) : row.stock ? (
                            <>
                              <div className="flex flex-wrap justify-between gap-3 mb-3">
                                <div className="flex items-center gap-2 text-sm text-slate-300">
                                  <Package size={17} className="text-blue-400" />
                                  Department-wise Available Stock
                                </div>

                                <div className="text-sm font-bold text-green-400">
                                  Total Available: {available}
                                </div>
                              </div>

                              {row.stock.department_stock.length > 0 ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                  {row.stock.department_stock.map(
                                    (department, departmentIndex) => (
                                      <div
                                        key={
                                          department.department_id ??
                                          departmentIndex
                                        }
                                        className="flex justify-between items-center bg-slate-800 rounded-lg px-3 py-2"
                                      >
                                        <span className="text-xs text-slate-300">
                                          {department.department_name ||
                                            `Department ${department.department_id}`}
                                        </span>

                                        <span className="font-semibold text-cyan-300">
                                          {department.available_qty}
                                        </span>
                                      </div>
                                    )
                                  )}
                                </div>
                              ) : (
                                <p className="text-sm text-orange-400">
                                  No department stock details available.
                                </p>
                              )}

                              {insufficient && (
                                <p className="mt-3 text-sm text-red-400">
                                  Insufficient stock. Available: {available},
                                  Requested: {quantity}
                                </p>
                              )}

                              {!insufficient && quantity > 0 && (
                                <p className="mt-3 text-sm text-green-400">
                                  <CheckCircle
                                    size={15}
                                    className="inline mr-1"
                                  />
                                  Available stock is sufficient.
                                </p>
                              )}
                            </>
                          ) : (
                            <p className="text-sm text-red-400">
                              Stock details unavailable. Please select the
                              item again or refresh.
                            </p>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs text-slate-400 mb-2">
                            GST (%)
                          </label>

                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            value={row.gst_rate}
                            onChange={(e) =>
                              updateItemField(
                                index,
                                "gst_rate",
                                e.target.value
                              )
                            }
                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 outline-none focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-xs text-slate-400 mb-2">
                            Taxable Amount
                          </label>
                          <div className="bg-slate-800 rounded-lg px-3 py-2.5 text-slate-200">
                            ₹{formatCurrency(row.taxable)}
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs text-slate-400 mb-2">
                            Item Total
                          </label>
                          <div className="bg-slate-800 rounded-lg px-3 py-2.5 font-semibold text-green-400">
                            ₹{formatCurrency(row.total)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* TOTALS */}
            <div className="flex justify-end">
              <div className="w-full md:w-96 bg-slate-950 border border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Taxable Amount</span>
                  <span>₹{formatCurrency(totals.taxable)}</span>
                </div>

                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">GST Amount</span>
                  <span>₹{formatCurrency(totals.gst)}</span>
                </div>

                <div className="border-t border-slate-700 pt-3 flex justify-between">
                  <span className="font-bold text-lg">Grand Total</span>
                  <span className="font-bold text-xl text-green-400">
                    ₹{formatCurrency(totals.grand)}
                  </span>
                </div>
              </div>
            </div>

            {/* CREATE BUTTON */}
            <div className="flex flex-col sm:flex-row justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setCustomer("");
                  setCustomerSearch("");
                  setItemSearch("");
                  setInvoiceItems([emptyInvoiceItem()]);
                }}
                disabled={saving}
                className="px-6 py-3 bg-slate-800 hover:bg-slate-700 rounded-xl"
              >
                Reset Form
              </button>

              <button
                type="button"
                onClick={createInvoice}
                disabled={saving}
                className="flex items-center justify-center gap-2 px-7 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 rounded-xl font-semibold"
              >
                {saving ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Creating...
                  </>
                ) : (
                  <>
                    <Plus size={18} />
                    Create Draft Invoice
                  </>
                )}
              </button>
            </div>

            <p className="text-xs text-slate-500 text-right">
              Creating a draft does not deduct stock. Stock is deducted only
              when the invoice is issued.
            </p>
          </div>
        </div>

        {/* INVOICE LIST */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-5 md:p-6 border-b border-slate-800">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold">
                  Recent Sales Invoices
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  View invoices and issue draft invoices.
                </p>
              </div>

              <input
                value={invoiceSearch}
                onChange={(e) => setInvoiceSearch(e.target.value)}
                placeholder="Search invoice / customer..."
                className="w-full lg:w-72 bg-slate-800 border border-slate-700 rounded-lg px-4 py-2.5 outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex flex-wrap gap-2 mt-5">
              {["all", "draft", "issued", "paid", "partial", "cancelled"].map(
                (status) => (
                  <button
                    key={status}
                    onClick={() => setInvoiceFilter(status)}
                    className={`px-4 py-2 rounded-lg text-xs font-semibold capitalize ${
                      invoiceFilter === status
                        ? "bg-blue-600 text-white"
                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    {status === "all" ? "All Invoices" : status}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px]">
              <thead className="bg-slate-950">
                <tr className="text-left text-xs uppercase text-slate-400">
                  <th className="p-4">Invoice Number</th>
                  <th className="p-4">Customer</th>
                  <th className="p-4">Invoice Date</th>
                  <th className="p-4 text-right">Amount</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 text-center">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-800">
                {filteredInvoices.map((invoice) => {
                  const status = String(
                    invoice.status || "draft"
                  ).toLowerCase();

                  return (
                    <tr
                      key={invoice.id}
                      className="hover:bg-slate-800/50"
                    >
                      <td className="p-4 font-semibold text-blue-300">
                        {invoice.invoice_number || `INV-${invoice.id}`}
                      </td>

                      <td className="p-4 text-slate-300">
                        {invoice.customer_name ||
                          invoice.customer?.full_name ||
                          invoice.customer?.name ||
                          "-"}
                      </td>

                      <td className="p-4 text-slate-400">
                        {invoice.invoice_date
                          ? dayjs(invoice.invoice_date).format("DD-MM-YYYY")
                          : "-"}
                      </td>

                      <td className="p-4 text-right font-semibold text-green-400">
                        ₹
                        {formatCurrency(
                          invoice.grand_total || invoice.total_amount
                        )}
                      </td>

                      <td className="p-4 text-center">
                        <StatusBadge status={status} />
                      </td>

                      <td className="p-4 text-center">
                        {status === "draft" ? (
                          <button
                            onClick={() => issueInvoice(invoice)}
                            disabled={issuingId === invoice.id}
                            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-slate-700 rounded-lg text-xs font-semibold"
                          >
                            {issuingId === invoice.id ? (
                              <>
                                <Loader2
                                  size={15}
                                  className="animate-spin"
                                />
                                Issuing...
                              </>
                            ) : (
                              <>
                                <CheckCircle size={15} />
                                Issue Invoice
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-500">
                            No action
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {filteredInvoices.length === 0 && !loading && (
                  <tr>
                    <td
                      colSpan="6"
                      className="p-12 text-center text-slate-400"
                    >
                      No invoices found.
                    </td>
                  </tr>
                )}

                {loading && (
                  <tr>
                    <td colSpan="6" className="p-12 text-center">
                      <Loader2 className="inline animate-spin text-blue-400" />
                      <span className="ml-2 text-slate-400">
                        Loading invoices...
                      </span>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------
// SUMMARY CARD
// --------------------------------------------------

function SummaryCard({ title, value, color }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
      <p className="text-sm text-slate-400">{title}</p>
      <p className={`text-3xl font-bold mt-3 ${color}`}>
        {value}
      </p>
    </div>
  );
}

// --------------------------------------------------
// STATUS BADGE
// --------------------------------------------------

function StatusBadge({ status }) {
  const styles = {
    draft: "bg-orange-500/10 text-orange-400 border-orange-500/30",
    issued: "bg-blue-500/10 text-blue-400 border-blue-500/30",
    paid: "bg-green-500/10 text-green-400 border-green-500/30",
    partial: "bg-yellow-500/10 text-yellow-400 border-yellow-500/30",
    cancelled: "bg-red-500/10 text-red-400 border-red-500/30",
  };

  return (
    <span
      className={`inline-block px-3 py-1 rounded-full border text-xs font-semibold capitalize ${
        styles[status] || styles.draft
      }`}
    >
      {status}
    </span>
  );
}
