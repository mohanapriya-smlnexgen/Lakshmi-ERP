// App.jsx – UPDATED: HR, Manager, TL now have full HR module access

import React, { useState, useEffect } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import api from "./services/api";

import { AuthProvider, useAuth } from "./context/AuthContext";

import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import Dashboard from "./pages/dashboard/Dashboard";
import SubOrganizationDashboard from "./pages/dashboard/SubOrganizationDashboard";
import SubOrgUserDashboard from "./pages/dashboard/SubOrgUserDashboard";
import SubOrgLogin from "./pages/auth/SubOrgLogin";
import EmployeeLogin from "./pages/modules/hr/pages/EmployeeLogin";
import QuotationsList from "./pages/modules/sales/components/QuotationsList";
import HRDashboard from "./pages/modules/hr/HRDashboard";
import EmployeeList from "./pages/modules/hr/pages/EmployeeList";
import AddEmployee from "./pages/modules/hr/pages/AddEmployee";
import PayrollPage from "./pages/modules/payroll/PayrollPage";
import PayrollDashboard from "./components/dashboard/payroll/payrollDashboard";
import SalarySetupWithESIPF from "./components/modules/payroll/SalarySetup";
import InvoiceGeneration from "./components/modules/payroll/InvoiceGeneration";
import MyProfile from "./pages/modules/hr/MyProfile";
import OrgTree from "./pages/modules/hr/pages/OrgTree";
import LeaveManagement from "./pages/modules/hr/pages/LeaveManagement";
import Reimbursement from "./pages/modules/hr/pages/Reimbursement";
import HRAttendance from "./components/modules/hr/HRAttendance";
import JobReferral from "./pages/modules/hr/pages/JobReferral";
import JobOpeningUpdate from "./pages/modules/hr/pages/JobOpeningUpdate";
import TaskDashboard from "./pages/dashboard/TaskDashboard";
import ChatPage from "./pages/modules/hr/ChatPage";
import DepartmentDesignationManagement from "./pages/modules/hr/pages/DepartmentDesignationManagement";
import MonthlyBudgetDashboard from "./pages/modules/finance/MonthlyBudgetDashboard";
import FinanceDashboard from "./pages/modules/finance/FinanaceDashboard";
import VendorList from './components/modules/finanace/vendor/VendorList';
import ItemCreate from "./pages/modules/inventory/ItemCreate";
import PurchaseOrderCreate from "./pages/modules/finance/PurchaseOrderCreate";
import InventoryDashboard from "./pages/dashboard/InventoryDashboard";
import QualityInspectionCreate from "./pages/modules/purchase/QualityInspectionCreate";
import GateEntryCreate from "./pages/modules/purchase/GateEntryCreate";
import VendorPaymentCreate from "./pages/modules/purchase/VendorPaymentCreate";
import VendorInvoiceCreate from "./pages/modules/purchase/VendorInvoiceCreate";
import GRNCreate from "./pages/modules/purchase/GRNCreate";
import PurchaseOrdersLists from "./pages/modules/finance/PurchaseOrdersLists";
import PurchaseOrderApproval from "./pages/modules/finance/PurchaseOrderApproval";
import StockDashboard from "./pages/modules/stocks/StockDashboard";
import GRNApprovalList from "./pages/modules/purchase/GRNApprovalList"
import CRMDashboard from "./pages/modules/crm/components/CRM Dashboard";
import ContactDetail from "./pages/modules/crm/components/ContactDetail";
import ContactForm from "./pages/modules/crm/components/ContactForm";
import ContactsList from "./pages/modules/crm/components/ContactsList";
import CallLogs from "./pages/modules/crm/components/CallLogs";
import Salesdashboard from "./pages/modules/sales/components/Salesdashboard";

// import CustomerDetail from "./pages/modules/crm/components/CustomerDetail";
import QualifiesLeads from "./pages/modules/sales/components/QualifiedLeadsList";
import CustomersList from "./pages/modules/sales/components/CustomersList";
import CustomerCreate from "./pages/modules/sales/components/CustomerCreate";
import CustomerDetail from "./pages/modules/sales/components/CustomerDetail";
import CustomerEdit from "./pages/modules/sales/components/CustomerEdit";
import SalesOrderCreate from "./pages/modules/sales/components/SalesOrderCreate";
import SalesOrderList from "./pages/modules/sales/components/SalesOrderList";
import LeadDetail from "./pages/modules/sales/components/LeadDetail";
import ManufacturingDashboard from "./components/modules/production/pages/ManufacturingDashboard";
import PendingSalesOrders from "./components/modules/production/pages/PendingSalesOrders";
/* -------------------- ROUTE GUARDS -------------------- */
import MachineCreate from "./components/modules/inventory/MachineCreate";
import MachineList from "./components/modules/inventory/MachineList";
import MachineEdit from "./components/modules/inventory/MachineEdit";
import DepartmentWork from "./components/modules/production/components/DepartmentWork";
import ProcessSetup from "./components/modules/production/components/ProcessSetup";
import TransactionForm from "./components/modules/production/components/TransactionForm";
import DepartmentStockMatrix from "./components/modules/production/pages/DepartmentStockMatrix";
import TransactionHistory from "./components/modules/production/components/TransactionHistory";
import CapacityDashboard from "./components/modules/production/pages/CapacityDashboard";
import MachineAssignmentForm from "./components/modules/production/components/MachineAssignmentForm";
import PlannedOrders from "./components/modules/production/components/PlannedOrder";
import ManufacturingOrders from "./components/modules/production/components/ManufacturingOrders";
import WorkOrdersList from "./components/modules/production/components/WorkOrdersList";
import LowStockAlerts from "./components/modules/inventory/LowStockAlert";
import QualityInspectionList from "./pages/modules/purchase/QualityInspectionList";
import FullStockLedger from "./pages/modules/sales/components/FullStockLedger";
import DispatchPage from "./pages/modules/sales/components/DispatchPage";
import VendorInvoice from "./pages/modules/finance/VendorInvoice";
import VendorPayment from "./pages/modules/finance/VendorPayment";
import SalesPaymentPage from "./pages/modules/sales/components/SalesPaymentPage";
import SalesInvoicePage from "./pages/modules/sales/components/SalesInvoicePage";
import SalesInvoiceList from "./pages/modules/sales/components/SalesInvoiceList";
import SalesReturn from "./pages/modules/sales/components/SalesReturn";
import SalesReturnList from "./pages/modules/sales/components/SalesReturnList";
import CustomerLedger from "./pages/modules/sales/pages/CustomerLedger";
import VendorLedger from "./pages/modules/sales/pages/VendorLedger";
import PurchaseReturnCreate from "./pages/modules/finance/pages/PurchaseReturnCreate";
import GSTReconciliation from "./pages/modules/finance/pages/GSTReconciliation";
import BankReconciliation from "./pages/modules/finance/pages/BankReconciliation";
import ProfitLossStatement from "./pages/modules/finance/pages/ProfitLossStatement";
import BalanceSheet from "./pages/modules/finance/pages/BalanceSheet";
import Test_CRM from "./pages/modules/crm/components/TestCRM";
import OpportunityDetails from "./pages/modules/crm/components/testcrm/Opportunity";
import TestCustomerDetails from "./pages/modules/crm/components/testcrm/TestCustomerDetails";
import TestContactsList from "./pages/modules/crm/components/testcrm/TestContactsList";
import TestContactForm from "./pages/modules/crm/components/testcrm/TestContactForm";
import TestContactDetail from "./pages/modules/crm/components/testcrm/TestContactDetail";
import TestCallLogs from "./pages/modules/crm/components/testcrm/TestCallLogs";
import CustomerDetails from "./pages/modules/crm/components/testcrm/TestCustomerDetails";
import TransportDashboard from "./pages/modules/transport/TransportDashboard";
import CreateTransport from "./pages/modules/transport/CreateTransportTrip";
import TransportTripList from "./pages/modules/transport/TransportTripList";
import TransportRouteList from "./pages/modules/transport/TransportRouteList";
import VehicleMaintance from "./pages/modules/transport/pages/VehicleMaintenancePage";
import TransportExpensePage from "./pages/modules/transport/pages/TransportExpensePage";
import TransportInvoicePage from "./pages/modules/transport/pages/TransportInvoicePage";
import VehicleList from "./pages/modules/transport/VehicleList";
import VehicleCreate from "./pages/modules/transport/VehicleCreate";
import DriverList from "./pages/modules/transport/DriverList";
import DriverCreate from "./pages/modules/transport/DriverCreate";
import FuelEntryList from "./pages/modules/transport/FuelEntryList";
import DeliveryProofManager from "./pages/modules/transport/DeliveryProofManager";
import AnalyticsDashboard from "./components/modules/business/AnalyticsDashboard";
import DailyProductReport from "./components/modules/inventory/DailyProductReport";


const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  if (loading)
    return (
      <div className="flex items-center justify-center min-h-screen">
        Loading...
      </div>
    );
  return isAuthenticated ? children : <Navigate to="/login" replace />;
};

// HR Module Access: HR Manager, Manager, Team Lead, Admin, Org Admins
const HRProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading, user } = useAuth();

  if (loading)
    return (
      <div className="flex items-center justify-center min-h-screen">
        Loading...
      </div>
    );

  const userRole = user?.org_role || user?.role; // Prefer org_role (HR Manager, Admin, etc.)

  const hasHRAccess = [
    "HR Manager",
    "Manager",
    // "Team Lead",
    "Admin", // From OrganizationUser
    "main_org_admin",
    "sub_org_admin",
    "super_admin",
    "MD",
  ].includes(userRole);

  return isAuthenticated && hasHRAccess ? (
    children
  ) : (
    <Navigate to="/dashboard" replace />
  );
};

// Payroll Access: Similar roles + Accountant
const PayrollProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading, user } = useAuth();

  if (loading)
    return (
      <div className="flex items-center justify-center min-h-screen">
        Loading...
      </div>
    );

  const userRole = user?.org_role || user?.role;

  const hasPayrollAccess = [
    "HR Manager",
    "Manager",
    // "Team Lead",
    "Admin",
    "main_org_admin",
    "sub_org_admin",
    "super_admin",
    "MD",
    "accountant", // if you have this role
  ].includes(userRole);

  return isAuthenticated && hasPayrollAccess ? (
    children
  ) : (
    <Navigate to="/dashboard" replace />
  );
};

/* -------------------- DASHBOARD ROUTER -------------------- */


const DashboardRouter = () => {
  const { user, loading } = useAuth();
  const [orgUserRole, setOrgUserRole] = useState(null);

  useEffect(() => {
    api
      .get("/organizations/suborg-user/role/")
      .then(res => setOrgUserRole(res.data?.role))
      .catch(() => { });
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        Loading...
      </div>
    );
  }

  // Super Admin → Main Dashboard
  if (user?.role === "super_admin") return <Dashboard />;

  // Main Org Admin → Main Dashboard
  if (user?.role === "main_org_admin") return <Dashboard />;

  // Sub Org Admin → Sub Organization Dashboard
  if (user?.role === "sub_org_admin") return <SubOrganizationDashboard />;

  // Accounts Manager → Finance Dashboard
  if (orgUserRole === "Accounts Manager") return <FinanceDashboard />;

  // HR Roles → HR Dashboard (even if user role is "user" or "employee")
  const hrRoles = ["HR Manager", "Manager", "Team Lead", "Admin"];
  if (orgUserRole && hrRoles.includes(orgUserRole)) return <HRDashboard />;

  // Regular Employee → Simple SubOrgUser Dashboard
  if (user?.role === "employee" || user?.role === "user") {
    return <SubOrgUserDashboard />;
  }

  // Fallback → Login
  return <Navigate to="/login" replace />;
};


/* -------------------- APP -------------------- */

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          {/* -------- PUBLIC -------- */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/employee_login" element={<EmployeeLogin />} />
          <Route path="/suborglogin" element={<SubOrgLogin />} />
          {/* -------- DASHBOARD -------- */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardRouter />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              
                <MyProfile />
             
            }
          />
          {/* -------- HR MODULE (Now accessible by HR, Manager, TL) -------- */}
          <Route
            path="/hr/dashboard"
            element={
              <HRProtectedRoute>
                <HRDashboard />
              </HRProtectedRoute>
            }
          />
          <Route
            path="/hr/employees"
            element={
              <HRProtectedRoute>
                <EmployeeList />
              </HRProtectedRoute>
            }
          />
          <Route
            path="/hr/employees/add"
            element={
              <HRProtectedRoute>
                <AddEmployee />
              </HRProtectedRoute>
            }
          />
          <Route
            path="/hr/attendance"
            element={
              <HRProtectedRoute>
                <HRAttendance />
              </HRProtectedRoute>
            }
          />
          <Route
            path="/hr/leaves"
            element={
              <HRProtectedRoute>
                <LeaveManagement />
              </HRProtectedRoute>
            }
          />
          <Route
            path="/hr/reimbursements"
            element={
              <HRProtectedRoute>
                <Reimbursement />
              </HRProtectedRoute>
            }
          />
          <Route
            path="/hr/org-tree"
            element={
              <HRProtectedRoute>
                <OrgTree />
              </HRProtectedRoute>
            }
          />
          <Route
            path="/hr/jobreferrals"
            element={
                <JobReferral />
            }
          />
          <Route
            path="/hr/jobopenings"
            element={
              <HRProtectedRoute>
                <JobOpeningUpdate />
              </HRProtectedRoute>
            }
          />
          <Route
            path="/hr/departments"
            element={
              <HRProtectedRoute>
                <DepartmentDesignationManagement />
              </HRProtectedRoute>
            }
          />
          {/* -------- PAYROLL -------- */}
          <Route
            path="/hr/payroll"
            element={
              <HRProtectedRoute>
                <PayrollPage />
              </HRProtectedRoute>
            }
          />
          <Route
            path="/payroll/dashboard"
            element={
              <PayrollProtectedRoute>
                <PayrollDashboard />
              </PayrollProtectedRoute>
            }
          />
          <Route
            path="/payroll/salary-setup"
            element={
              <PayrollProtectedRoute>
                <SalarySetupWithESIPF />
              </PayrollProtectedRoute>
            }
          />
          <Route
            path="/payroll/invoice-generation"
            element={
              <PayrollProtectedRoute>
                <InvoiceGeneration />
              </PayrollProtectedRoute>
            }
          />
          {/* -------- OTHER HR FEATURES -------- */}
          <Route
            path="/hr/tasks"
            element={
              // <HRProtectedRoute>
                <TaskDashboard />
              // </HRProtectedRoute>
            }
          />
          <Route
            path="/hr/chat"
            element={
              // <HRProtectedRoute>
                <ChatPage />
              // </HRProtectedRoute>
            }
          />
          <Route path="/vendors" element={<VendorList />} />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route
            path="/payroll"
            element={<Navigate to="/hr/payroll" replace />}
          />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
          <Route path="/full-ledger" element={<FullStockLedger />} />
          <Route path="/finance/budgets" element={<MonthlyBudgetDashboard />} />
          <Route path="/items/create" element={<ItemCreate />} />
          <Route path="/purchase-orders" element={<PurchaseOrderCreate />} />
          <Route path="/inventory/dashboard" element={<InventoryDashboard />} />
          <Route path="/process-setup" element={<ProcessSetup />} />
        <Route path="/department/:id" element={<DepartmentWork />} />         
         <Route path="/department-transaction" element={<TransactionForm/>}/>
          <Route path="/vendor-payments/create" element={<VendorPaymentCreate />} />
          <Route path="/vendor-invoices/create" element={<VendorInvoiceCreate />} />
          <Route path="/overall-stock" element={<DepartmentStockMatrix/>} />
          <Route path="/grns/create" element={<GRNCreate />} />
          <Route path="/QC" element={<QualityInspectionCreate />} />
          <Route path="/gate-entry" element={<GateEntryCreate />} />
          <Route path="/purchase/orders" element={<PurchaseOrdersLists />} />
          <Route path="/pending-PO" element={<PurchaseOrderApproval />} />
          <Route path="/low-stock" element={<LowStockAlerts/>}/>
          <Route path="/QC-list" element={<QualityInspectionList />} />
          <Route path="/dispatch" element={<DispatchPage/>} />
          <Route path="/inventory/items" element={<StockDashboard />} />
          <Route path="/grn/pending-approval" element={<GRNApprovalList />} />
          <Route path="/accounting/dashboard" element={<FinanceDashboard />} />
          <Route path="/crm/dashboard" element={<CRMDashboard />} />
          <Route path="/crm/contacts" element={<ContactsList />} />
          <Route path="/crm/contacts/new" element={<ContactForm />} />
          <Route path="/crm/contacts/:id" element={<ContactDetail />} />
          <Route path="/crm/contacts/:id/edit" element={<ContactForm />} />
          <Route path="/call-logs" element={<CallLogs />} />
          <Route path="/sales/dashboard" element={<Salesdashboard />} />
          {/* <Route path="/customers/:id" element={<CustomerDetail />} /> */}
          <Route path="/sales/qualifiedleads" element={<QualifiesLeads />} />
          <Route path="/sales/leads/:id" element={<LeadDetail />} />
          <Route path="/sales/quotations" element={<QuotationsList />} />
          <Route path="/sales/customers" element={<CustomersList />} />
          <Route path="/crm/customers/create" element={<CustomerCreate />} />
          <Route path="/sale/customers/:id" element={<CustomerDetail />} />
          <Route path="/sale/customers/:id/edit" element={<CustomerEdit />} />
          <Route path="/sale/orders/create" element={<SalesOrderCreate />} />
          <Route path="/sale/list" element={<SalesOrderList />} />
          <Route path="/manufacturing/dashboard" element={<ManufacturingDashboard />} />
          <Route path='/production/pending-sales-orders' element={<PendingSalesOrders />} />
          <Route path="/machines/create" element={<MachineCreate />} />
          <Route path="/machines-list" element={<MachineList />} />
          <Route path="/machines/edit/:id" element={<MachineEdit />} />
          <Route path="/transaction-history" element={<TransactionHistory/>} />
          <Route path='/capacity/dashboard' element={<CapacityDashboard/>} />
          <Route path='/machine-assign' element={<MachineAssignmentForm/>} />
          <Route path="/workorder-list" element={<WorkOrdersList/>}/>
          <Route path="/planned-orders" element={<PlannedOrders />} />
          <Route path="/manufacture-orders" element={<ManufacturingOrders/>}/>
          {/* <Route path="/workorder-list" element={<WorkOrderList/>}/> */}
          <Route path="/vendor-invoice" element={<VendorInvoice />} />
          <Route path="/vendor-payment" element={<VendorPayment/>}/>
          <Route path="/sales-payments" element={<SalesPaymentPage />} />
          <Route path="/sales-invoice" element={<SalesInvoicePage/>} />
          <Route path="/sales-invoice-list" element={<SalesInvoiceList/>} />
          <Route path="/sales-return" element={<SalesReturn />} />
          <Route path="/sales-return-list" element={<SalesReturnList />} />
          <Route path="/customer-ledger/:id" element={<CustomerLedger />} />
          <Route path="/vendor-ledger" element={<VendorLedger />} />
          <Route path ="/purchase-return" element={<PurchaseReturnCreate/>}/>
          <Route path="/gst-reconciliation" element={<GSTReconciliation/>} />
          <Route path="/bank-reconciliation" element={<BankReconciliation />} />
          <Route path="/profit-loss" element={<ProfitLossStatement />} />
          <Route path="/balance-sheet" element={<BalanceSheet/>}/>
<Route path="/crm-test" element={<Test_CRM />} />
<Route path="/crm/contacts-test" element={<TestContactsList />} />
<Route path="/crm/contacts/new-test" element={<TestContactForm />} />
<Route path="/crm/contacts-test/:id" element={<TestContactDetail />} />
<Route path="/crm/contacts-test/:id/edit" element={<TestContactForm />} />
<Route path="/crm/customers-test/:id" element={<CustomerDetails />} />
<Route path="/crm/opportunities-test/:id" element={<OpportunityDetails />} />
<Route path="/crm/call-logs-test" element={<CallLogs />} />
<Route path="/transport" element={<TransportDashboard />} />
<Route path="/transport/trips" element={<CreateTransport />} />
<Route path="/transport-list" element={<TransportTripList />} />
<Route path="/transport/routes" element={<TransportRouteList />} />
<Route path="/transport/maintenance" element={<VehicleMaintance />} />
<Route path="/transport/expenses" element={<TransportExpensePage />} />
<Route path="/transport/invoices" element={<TransportInvoicePage />} />
<Route path="/transport/vehicles" element={<VehicleList />} />
<Route path="/transport/vehicles/create" element={<VehicleCreate />} />
<Route
  path="/transport/fuel"
  element={<FuelEntryList />}
/>
<Route path="/transport/drivers" element={<DriverList />} />
<Route path="/transport/drivers/create" element={<DriverCreate />} />
<Route path="/transport/delivery-proofs" element={<DeliveryProofManager />} />
<Route path="/analytics/dashboard" element={<AnalyticsDashboard />} />
<Route path="/inventory/daily-product-report" element={<DailyProductReport />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}
export default App;