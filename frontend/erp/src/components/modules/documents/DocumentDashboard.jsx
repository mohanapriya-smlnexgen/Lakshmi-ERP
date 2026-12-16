import React, { useEffect, useMemo, useState } from "react";
import api from "../../../services/api";
import {
  Search,
  FileText,
  Users,
  Calendar,
  Briefcase,
  Download,
  Eye,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
const ITEMS_PER_PAGE_OPTIONS = [10, 25, 50, 100];
const DocumentDashboard = () => {
  const [loading, setLoading] = useState(true);
  const [payrollDocuments, setPayrollDocuments] = useState([]);
  const [employeeDocuments, setEmployeeDocuments] = useState([]);
  const [quotations, setQuotations] = useState([]);
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("ALL");
  const [docType, setDocType] = useState("ALL");
  const [selectedMonth, setSelectedMonth] = useState("ALL");
  const [selectedYear, setSelectedYear] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);
  useEffect(() => {
    fetchData();
  }, []);
  const fetchData = async () => {
    try {
      const [invoiceRes, employeeRes, quotationRes] = await Promise.all([
        api.get("/hr/invoices/"),
        api.get("/hr/employee-documents/"),
        api.get("/sale/quotations/"),
      ]);
      setPayrollDocuments(invoiceRes.data.invoices || []);
      setEmployeeDocuments(employeeRes.data || []);
      setQuotations(quotationRes.data || []);
    } catch (err) {
      console.error("Error fetching documents:", err);
    } finally {
      setLoading(false);
    }
  };
  const allDocuments = useMemo(() => {
    const payroll = payrollDocuments.map((doc) => ({
      id: doc.id,
      employee: doc.employee_name,
      employeeCode: doc.employee_code,
      department: "Payroll",
      type: "Payslip",
      date: doc.generated_date,
      month: doc.month_name,
      year: doc.year,
      file: `/api/hr/payroll/payslip/${doc.id}/pdf/`,
      fileName: `${doc.employee_name}_${doc.month_name}_${doc.year}.pdf`,
    }));
  const employee = employeeDocuments.map((doc) => ({
      id: doc.id,
      employee: doc.employee_name || "Employee",
      employeeCode: "",
      department: "HR",
      type: doc.title,
      date: doc.uploaded_at,
      month: "",
      year: "",
      file: doc.file,
      fileName: doc.file ? doc.file.split("/").pop() : "",
    }));
    // Fixed Quotation Mapping
    const salesQuotations = quotations.map((q) => ({
      id: q.id,
      employee: q.customer_name || q.lead_name || "Customer",
      employeeCode: q.customer_code || "",
      department: "Sales",
      type: "Quotation",
      date: q.created_at || q.date || q.quotation_date,
      month: "",
      year: "",
      file: q.pdf_url || `/sale/quotations/${q.id}/pdf/`,   // ← Fixed
      fileName: `Quotation_${q.quotation_number || q.id}.pdf`,
      quotationNumber: q.quotation_number,
    }));
    return [...employee, ...payroll, ...salesQuotations].sort(
      (a, b) => new Date(b.date || 0) - new Date(a.date || 0)
    );
  }, [employeeDocuments, payrollDocuments, quotations]);
  const departments = useMemo(() => ["ALL", ...new Set(allDocuments.map((doc) => doc.department))], [allDocuments]);
  const uniqueTypes = useMemo(() => ["ALL", ...new Set(allDocuments.map((doc) => doc.type))], [allDocuments]);
  const months = ["ALL", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const years = useMemo(() => {
    const uniqueYears = new Set(allDocuments.map(doc => doc.year).filter(Boolean));
    return ["ALL", ...Array.from(uniqueYears).sort((a, b) => b - a)];
  }, [allDocuments]);
  const filteredDocuments = useMemo(() => {
    return allDocuments.filter((doc) => {
      const keyword = search.toLowerCase();
      const matchesSearch =
        doc.employee?.toLowerCase().includes(keyword) ||
        doc.fileName?.toLowerCase().includes(keyword) ||
        doc.type?.toLowerCase().includes(keyword) ||
        (doc.quotationNumber && doc.quotationNumber.toLowerCase().includes(keyword));
      const matchesDepartment = department === "ALL" || doc.department === department;
      const matchesType = docType === "ALL" || doc.type === docType;
      const matchesMonth = selectedMonth === "ALL" || doc.month === selectedMonth;
      const matchesYear = selectedYear === "ALL" || String(doc.year) === selectedYear;
      return matchesSearch && matchesDepartment && matchesType && matchesMonth && matchesYear;
    });
  }, [allDocuments, search, department, docType, selectedMonth, selectedYear]);
  const totalPages = Math.ceil(filteredDocuments.length / itemsPerPage);
  const paginatedDocuments = filteredDocuments.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );
  useEffect(() => {
    setCurrentPage(1);
  }, [search, department, docType, selectedMonth, selectedYear, itemsPerPage]);
  const handleExport = () => {
    if (filteredDocuments.length === 0) {
      alert("No documents to export!");
      return;
    }
    const csvContent = [
      ["Employee/Customer", "Code", "Department", "Type", "File Name", "Date", "Month", "Year"],
      ...filteredDocuments.map(doc => [
        doc.employee,
        doc.employeeCode || doc.quotationNumber || "",
        doc.department,
        doc.type,
        doc.fileName,
        doc.date ? new Date(doc.date).toLocaleDateString('en-IN') : "",
        doc.month || "",
        doc.year || ""
      ])
    ].map(row => row.map(field => `"${field}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `Documents_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };
  const totalDocs = allDocuments.length;
  const thisMonthDocs = allDocuments.filter(doc => {
    if (!doc.date) return false;
    const d = new Date(doc.date);
    const now = new Date();
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;
  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between mb-8">
          <div>
            <h1 className="text-4xl font-bold text-gray-800">Document Management</h1>
            <p className="text-gray-600 mt-2">HR, Payroll & Sales Documents</p>
          </div>
          <button
            onClick={handleExport}
            className="mt-4 lg:mt-0 flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl font-medium transition"
          >
            <Download size={20} />
            Export CSV (Filtered)
          </button>
        </div>
        {/* Stats & Filters - Same as before */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-2xl shadow p-6">
            <p className="text-sm text-gray-500">Total Documents</p>
            <h2 className="text-4xl font-bold mt-2">{totalDocs}</h2>
          </div>
          <div className="bg-white rounded-2xl shadow p-6">
            <p className="text-sm text-gray-500">This Month</p>
            <h2 className="text-4xl font-bold mt-2 text-orange-600">{thisMonthDocs}</h2>
          </div>
        </div>
        {/* Filters */}
        <div className="bg-white rounded-2xl shadow p-6 mb-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
            <div className="lg:col-span-2 relative">
              <Search className="absolute left-4 top-3.5 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="Search employee, customer, quotation..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-11 pr-4 py-3 border rounded-xl focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <select value={department} onChange={(e) => setDepartment(e.target.value)} className="border rounded-xl px-4 py-3">
              {departments.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <select value={docType} onChange={(e) => setDocType(e.target.value)} className="border rounded-xl px-4 py-3">
              {uniqueTypes.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <select value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} className="border rounded-xl px-4 py-3">
              {months.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <select value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)} className="border rounded-xl px-4 py-3">
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </div>
        {/* Table */}
        <div className="bg-white rounded-2xl shadow overflow-hidden">
          <div className="flex items-center justify-between px-6 py-5 border-b bg-gray-50">
            <h2 className="text-xl font-semibold">Documents List</h2>
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-500">{filteredDocuments.length} results</span>
              <select
                value={itemsPerPage}
                onChange={(e) => setItemsPerPage(Number(e.target.value))}
                className="border rounded-lg px-3 py-1.5 text-sm"
              >
                {ITEMS_PER_PAGE_OPTIONS.map(n => (
                  <option key={n} value={n}>{n} / page</option>
                ))}
              </select>
            </div>
          </div>

          {loading ? (
            <div className="py-32 text-center">Loading documents...</div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="text-left px-6 py-4">Employee / Customer</th>
                      <th className="text-left px-6 py-4">Department</th>
                      <th className="text-left px-6 py-4">Document</th>
                      <th className="text-left px-6 py-4">File Name</th>
                      <th className="text-left px-6 py-4">Date</th>
                      <th className="text-center px-6 py-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {paginatedDocuments.length > 0 ? (
                      paginatedDocuments.map((doc) => (
                        <tr key={`${doc.department}-${doc.id}`} className="hover:bg-gray-50">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center font-bold text-blue-700">
                                {doc.employee?.charAt(0) || "C"}
                              </div>
                              <div>
                                <p className="font-medium">{doc.employee}</p>
                                <p className="text-xs text-gray-500">
                                  {doc.employeeCode || doc.quotationNumber || ""}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                              doc.department === "Payroll" ? "bg-green-100 text-green-700" :
                              doc.department === "Sales" ? "bg-purple-100 text-purple-700" :
                              "bg-blue-100 text-blue-700"
                            }`}>
                              {doc.department}
                            </span>
                          </td>
                          <td className="px-6 py-4 font-medium">{doc.type}</td>
                          <td className="px-6 py-4 text-sm text-gray-600">{doc.fileName}</td>
                          <td className="px-6 py-4 text-gray-600">
                            {doc.date ? new Date(doc.date).toLocaleDateString('en-IN') : "-"}
                          </td>
                          <td className="px-6 py-4 text-center">
                            <div className="flex gap-2 justify-center">
                              <a 
                                href={doc.file} 
                                target="_blank" 
                                rel="noreferrer" 
                                className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"
                              >
                                <Eye size={20} />
                              </a>
                              <a 
                                href={doc.file} 
                                download 
                                className="p-2 text-green-600 hover:bg-green-50 rounded-lg"
                              >
                                <Download size={20} />
                              </a>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="text-center py-20 text-gray-500">
                          No documents found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 && (
                <div className="flex items-center justify-between px-6 py-5 border-t bg-gray-50">
                  <p className="text-sm text-gray-500">
                    Showing {(currentPage - 1) * itemsPerPage + 1} to{" "}
                    {Math.min(currentPage * itemsPerPage, filteredDocuments.length)} of{" "}
                    {filteredDocuments.length} documents
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
                      disabled={currentPage === 1}
                      className="flex items-center gap-1 px-4 py-2 border rounded-lg disabled:opacity-50 hover:bg-gray-100"
                    >
                      <ChevronLeft size={18} /> Prev
                    </button>
                    <div className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium">
                      {currentPage} / {totalPages}
                    </div>
                    <button
                      onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))}
                      disabled={currentPage === totalPages}
                      className="flex items-center gap-1 px-4 py-2 border rounded-lg disabled:opacity-50 hover:bg-gray-100"
                    >
                      Next <ChevronRight size={18} />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
export default DocumentDashboard;