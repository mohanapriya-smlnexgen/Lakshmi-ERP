from rest_framework.viewsets import ModelViewSet
from rest_framework.permissions import IsAuthenticated
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db.models import Sum, F, Value ,Q, DecimalField
from django.db.models.functions import Coalesce
from decimal import Decimal
from rest_framework import status,viewsets
from django.db import transaction
from datetime import date
from django.utils import timezone
from rest_framework.views import APIView
from django.db.models import Sum, Case, When, Value, DecimalField, F
from .models import Dispatch, PurchaseReturn, PurchaseReturnItem, StockLedger
from .serializers import DispatchSerializer
from apps.sales.models import SalesOrderItem, GSTSettings
from apps.sales.models import SalesOrder
from apps.crm.models import Customer  # Adjust import based on your structure
from .models import (
    Item,
    PurchaseOrder, PurchaseOrderItem,
    GateEntry,
    GRN,
    QualityInspection,
    VendorInvoice,
    VendorPayment,Machine
)
from .serializers import (
    ItemSerializer,
    PurchaseOrderSerializer,
    GateEntrySerializer,
    GRNSerializer,
    QualityInspectionSerializer,
    VendorInvoiceSerializer,
    VendorPaymentSerializer,MachineSerializer
)
# apps/inventory/views.py
from .models import Dispatch, DispatchItem, StockLedger, Item
from .serializers import DispatchSerializer
from apps.sales.models import SalesOrderItem
from apps.sales.models import SalesOrder
from .models import Item
from django.utils import timezone
from django.shortcuts import get_object_or_404
from apps.inventory.models import (
    Item,
    StockLedger,
)
from apps.hr.models import Department
from apps.production.models import DepartmentTransaction
from django.contrib.auth import get_user_model

class ItemListForQuotation(APIView):
    def get(self, request):
        items = Item.objects.filter(organization=request.user.organization)
        serializer = ItemSerializer(items, many=True)
        return Response(serializer.data)
    
from apps.finance.services.voucher_service import create_voucher
from apps.inventory.models import StockLedger

# ========================= ITEM =========================
class ItemViewSet(ModelViewSet):
    queryset = Item.objects.all()
    serializer_class = ItemSerializer
    permission_classes = [IsAuthenticated]

# ========================= PURCHASE ORDER =========================
class PurchaseOrderViewSet(ModelViewSet):
    serializer_class = PurchaseOrderSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return PurchaseOrder.objects.filter(
            organization=self.request.user.organization
        )

    @action(detail=False, methods=["get"])
    def pending_for_gate(self, request):
        qs = self.get_queryset().filter(status="approved").annotate(
            total_ordered=Coalesce(Sum("items__ordered_qty"), 0),
            total_received=Coalesce(Sum("items__received_qty"), 0)
        ).filter(total_ordered__gt=F("total_received"))
        serializer = self.get_serializer(qs, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        po = self.get_object()
        if po.status != "draft":
            return Response({"error": "Only draft POs can be approved"}, status=400)
        po.status = "approved"
        po.save()
        return Response({"status": "approved"})

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        po = self.get_object()
        if po.status != "draft":
            return Response({"error": "Only draft POs can be rejected"}, status=400)
        po.status = "cancelled"  # or "rejected"
        po.save()
        # Optional: save rejection reason
        return Response({"status": "rejected"})

# ========================= GATE ENTRY =========================
class GateEntryViewSet(ModelViewSet):
    serializer_class = GateEntrySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return GateEntry.objects.filter(
            organization=self.request.user.organization
        )

    @action(detail=False, methods=['get'], url_path='pending-for-qc')
    def pending_for_qc(self, request):
        qs = self.get_queryset().filter(status__in=['pending_qc', 'qc_in_progress'])
        serializer = self.get_serializer(qs, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'], url_path='ready-for-grn')
    def ready_for_grn(self, request):
        from django.db.models import Exists, OuterRef
        from .models import QualityInspection

        qs = self.get_queryset().filter(
            Exists(
                QualityInspection.objects.filter(
                    gate_entry=OuterRef('pk'),
                    is_approved=True
                )
            )
        ).distinct()

        print(f"[GRN-READY] Found {qs.count()} gate entries with approved QC")

        serializer = self.get_serializer(qs, many=True)
        return Response(serializer.data)

class GRNViewSet(viewsets.ModelViewSet):
    serializer_class = GRNSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return GRN.objects.filter(
            organization=self.request.user.organization
        ).select_related('po', 'po__vendor')
    @action(detail=False, methods=["get"])
    def pending_for_approval(self, request):
        qs = self.get_queryset().filter(status="pending_approval")
        serializer = self.get_serializer(qs, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=["get"], url_path="pending-for-invoice")
    def pending_for_invoice(self, request):
        qs = self.get_queryset().filter(status="approved").exclude(
            id__in=VendorInvoice.objects.filter(
                organization=request.user.organization
            ).values_list("grn_id", flat=True)
        ).select_related('po', 'po__vendor').prefetch_related('items')
        
        serializer = GRNSerializer(qs, many=True)
        return Response(serializer.data)

    # ====================== CREATE INVOICE FROM GRN ======================
    @action(detail=True, methods=['post'], url_path='create-from-grn')
    @transaction.atomic
    def create_from_grn(self, request, pk=None):
        grn = self.get_object()

        if VendorInvoice.objects.filter(grn=grn).exists():
            return Response({"error": "Invoice already exists for this GRN"}, 
                            status=status.HTTP_400_BAD_REQUEST)

        # Auto calculate total_amount from GRN items
        total_amount = grn.items.aggregate(
            total=Sum(F('received_qty') * F('grn__po__items__unit_price'))
        )['total'] or Decimal('0.00')

        serializer = VendorInvoiceCreateSerializer(data=request.data)
        if serializer.is_valid():
            invoice = serializer.save(
                organization=request.user.organization,
                vendor=grn.po.vendor,
                grn=grn,
                total_amount=total_amount   # Auto set
            )
            return Response(VendorInvoiceSerializer(invoice).data, status=status.HTTP_201_CREATED)
        
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    
    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):

        try:
            with transaction.atomic():

                # Lock GRN to prevent concurrent approvals
                grn = GRN.objects.select_for_update().get(
                    pk=pk,
                    organization=request.user.organization
                )

                if grn.status != 'pending_approval':
                    return Response(
                        {
                            "error": f"GRN is already {grn.status}"
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

                if not grn.po:
                    raise ValueError("GRN has no linked Purchase Order")

                grn_items = list(
                    grn.items.select_related('item')
                )

                if not grn_items:
                    raise ValueError("GRN has no items")

                total_value = Decimal('0.00')
                created_count = 0

                for grn_item in grn_items:

                    # Lock matching PO item
                    po_item = (
                        PurchaseOrderItem.objects
                        .select_for_update()
                        .filter(
                            purchase_order=grn.po,
                            item=grn_item.item
                        )
                        .first()
                    )

                    if not po_item:
                        raise ValueError(
                            f"PO item not found: {grn_item.item.code}"
                        )

                    ref = (
                        f"GRN-{grn.grn_number}-"
                        f"{grn_item.item.code}"
                    )

                    # Check duplicate ledger
                    ledger_exists = StockLedger.objects.filter(
                        item=grn_item.item,
                        reference=ref,
                        transaction_type='IN'
                    ).exists()

                    if ledger_exists:
                        raise ValueError(
                            f"Stock ledger already exists for "
                            f"{grn_item.item.code}. "
                            f"Please verify existing records."
                        )

                    # Update PO received quantity
                    po_item.received_qty = (
                        po_item.received_qty + grn_item.received_qty
                    )

                    po_item.save(
                        update_fields=['received_qty']
                    )

                    # Create stock IN entry
                    StockLedger.objects.create(
                        item=grn_item.item,
                        quantity=grn_item.received_qty,
                        transaction_type='IN',
                        reference=ref,
                        created_by=request.user,

                        # Department mapping will be added
                        # after confirming PO department format.
                    )

                    created_count += 1

                    total_value += (
                        grn_item.received_qty * po_item.unit_price
                    )

                # Approve GRN
                grn.status = 'approved'
                grn.approved_by = request.user
                grn.approved_at = timezone.now()

                grn.save(
                    update_fields=[
                        'status',
                        'approved_by',
                        'approved_at'
                    ]
                )

                # Close PO if all quantities received
                grn.po.check_and_close()

            return Response(
                {
                    "message": "GRN approved and stock updated successfully",
                    "grn_number": grn.grn_number,
                    "items_processed": created_count,
                    "total_value": float(total_value)
                },
                status=status.HTTP_200_OK
            )

        except GRN.DoesNotExist:
            return Response(
                {"error": "GRN not found"},
                status=status.HTTP_404_NOT_FOUND
            )

        except ValueError as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )

        except Exception as e:
            import traceback
            traceback.print_exc()

            return Response(
                {
                    "error": "GRN approval failed",
                    "detail": str(e)
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

# ========================= QUALITY INSPECTION =========================
class QualityInspectionViewSet(ModelViewSet):
    serializer_class = QualityInspectionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = QualityInspection.objects.filter(
            gate_entry__organization=self.request.user.organization
        )

        gate_entry = self.request.query_params.get('gate_entry')
        is_approved = self.request.query_params.get('is_approved')

        if gate_entry:
            qs = qs.filter(gate_entry_id=gate_entry)

        if is_approved is not None:
            qs = qs.filter(is_approved=is_approved.lower() == 'true')

        return qs

    # ====================== MANUAL APPROVE ACTION ======================
    @action(detail=True, methods=['post'], url_path='approve')
    @transaction.atomic
    def approve(self, request, pk=None):
        """
        Manually approve a Quality Inspection that was created with is_approved=False
        Example: POST /api/quality-inspections/13/approve/
        """
        inspection = self.get_object()

        # Check if already approved
        if inspection.is_approved:
            return Response({
                "detail": "This quality inspection is already approved."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Update approval fields
        inspection.is_approved = True
        inspection.inspected_by = request.user

        # Update remarks if provided in request
        if 'remarks' in request.data and request.data['remarks']:
            inspection.remarks = request.data['remarks']

        # Update related GateEntry status to 'qc_passed'
        gate = inspection.gate_entry
        gate.status = 'qc_passed'
        gate.save(update_fields=['status'])

        # Save inspection changes
        inspection.save(update_fields=['is_approved', 'inspected_by', 'remarks'])

        # Return updated data
        serializer = self.get_serializer(inspection)
        
        return Response({
            "message": "Quality Inspection approved successfully.",
            "data": serializer.data
        }, status=status.HTTP_200_OK)

    # ====================== OPTIONAL: REJECT ACTION ======================
    @action(detail=True, methods=['post'], url_path='reject')
    @transaction.atomic
    def reject(self, request, pk=None):
        """
        Manually reject a Quality Inspection
        Example: POST /api/quality-inspections/13/reject/
        """
        inspection = self.get_object()

        if inspection.is_approved:
            return Response({
                "detail": "Cannot reject an already approved inspection."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Update fields
        inspection.is_approved = False
        inspection.inspected_by = request.user

        if 'remarks' in request.data and request.data['remarks']:
            inspection.remarks = request.data['remarks']

        # Update GateEntry status
        gate = inspection.gate_entry
        gate.status = 'qc_rejected'
        gate.save(update_fields=['status'])

        inspection.save(update_fields=['is_approved', 'inspected_by', 'remarks'])

        serializer = self.get_serializer(inspection)

        return Response({
            "message": "Quality Inspection rejected.",
            "data": serializer.data
        }, status=status.HTTP_200_OK)

# ========================= VENDOR INVOICE =========================
# ========================= VENDOR INVOICE & PAYMENT =========================
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from django.db.models import Sum, F, Value, DecimalField
from django.db.models.functions import Coalesce
from decimal import Decimal
from .models import (
    VendorInvoice, VendorPayment, GRN, PurchaseOrderItem
)
from .serializers import (
    VendorInvoiceSerializer, 
    VendorPaymentSerializer,
    VendorInvoiceCreateSerializer  # We'll create this
)

# apps/inventory/views.py

class VendorInvoiceViewSet(viewsets.ModelViewSet):
    queryset = VendorInvoice.objects.all().prefetch_related("items")
    serializer_class = VendorInvoiceSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return VendorInvoice.objects.filter(
            organization=self.request.user.organization
        ).select_related('vendor', 'grn', 'grn__po', 'grn__po__vendor')

    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            return VendorInvoiceCreateSerializer
        return VendorInvoiceSerializer
    @action(detail=False, methods=["get"])
    def pending_for_invoice(self, request):
        qs = GRN.objects.filter(
            organization=request.user.organization,
            status='approved'
        ).exclude(
            id__in=VendorInvoice.objects.filter(
                organization=request.user.organization
            ).values_list('grn_id', flat=True)
        ).select_related('po', 'po__vendor').prefetch_related('items')

        serializer = GRNSerializer(qs, many=True)
        return Response(serializer.data)
    @action(detail=False, methods=['get'], url_path='summary')
    def summary(self, request):
        from decimal import Decimal
        from datetime import date
        from django.db.models import Sum, Value, DecimalField
        from django.db.models.functions import Coalesce

        today = date.today()

        qs = VendorInvoice.objects.filter(
            organization=request.user.organization
        ).annotate(
            paid=Coalesce(
                Sum('payments__amount'),
                Decimal('0.00'),
                output_field=DecimalField(max_digits=12, decimal_places=2)
            )
        )

        data = []

        for inv in qs:
            paid = inv.paid or Decimal('0.00')
            balance = inv.total_amount - paid

            status = "pending"

            if paid >= inv.total_amount:
                status = "paid"
            elif paid > 0:
                status = "partial"

            if inv.due_date and inv.due_date < today and balance > 0:
                status = "overdue"

            data.append({
                "id": inv.id,
                "invoice_number": inv.invoice_number,
                "vendor": inv.vendor.name,
                "total": float(inv.total_amount),
                "paid": float(paid),
                "balance": float(balance),
                "status": status,
                "due_date": inv.due_date
            })

        return Response(data) 

class VendorPaymentViewSet(viewsets.ModelViewSet):
    serializer_class = VendorPaymentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return VendorPayment.objects.filter(
            invoice__organization=self.request.user.organization
        ).select_related('invoice', 'invoice__vendor')

    def perform_create(self, serializer):
        with transaction.atomic():
            payment = serializer.save(
                organization=self.request.user.organization,
                created_by=self.request.user
            )

            invoice = payment.invoice

            # Update paid amount and status
            invoice.paid_amount = (invoice.paid_amount or Decimal('0')) + payment.amount

            if invoice.paid_amount >= invoice.total_amount:
                invoice.status = "paid"
            elif invoice.paid_amount > 0:
                invoice.status = "partial"
            else:
                invoice.status = "pending"

            invoice.save(update_fields=['paid_amount', 'status'])

from decimal import Decimal
from django.db.models import Sum, Q, F, DecimalField
from django.db.models.functions import Coalesce
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response


class InventoryDashboardStatsAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        # Get organization
        organization = getattr(request.user, 'organization', None)

        if not organization:
            return Response({"error": "Organization not found"}, status=400)

        # Annotate current stock
        items = Item.objects.filter(organization=organization).annotate(
            current_stock=Coalesce(
                Sum(
                    'grnitem__received_qty',
                    filter=Q(grnitem__grn__status='approved'),
                    output_field=DecimalField(max_digits=20, decimal_places=2)
                ),
                Decimal('0.00')
            )
        )

        # Total items
        total_items = items.count()

        # Out of stock
        out_of_stock = items.filter(current_stock=0).count()

        # Low stock
        LOW_STOCK_THRESHOLD = Decimal('5.00')

        low_stock = items.filter(
            current_stock__gt=0,
            current_stock__lte=LOW_STOCK_THRESHOLD
        ).count()

        # ✅ FIXED INVENTORY VALUE CALCULATION
        inventory_value = items.aggregate(
            total=Coalesce(
                Sum(
                    F('current_stock') * F('standard_price'),
                    output_field=DecimalField(max_digits=20, decimal_places=2)
                ),
                Decimal('0.00')
            )
        )['total']

        # Pending Purchase Orders
        pending_pos = PurchaseOrder.objects.filter(
            organization=organization,
            status__in=['draft', 'approved']
        ).count()

        # Pending GRNs
        pending_grns = GRN.objects.filter(
            organization=organization,
            status='pending_approval'
        ).count()

        data = {
            "totalItems": total_items,
            "lowStock": low_stock,
            "outOfStock": out_of_stock,
            "inventoryValue": float(inventory_value or 0),
            "pendingPOs": pending_pos,
            "pendingGRNs": pending_grns,
        }

        return Response(data)
class InventoryDashboardStatsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        # Example – adjust based on your real logic
        low_stock = Item.objects.filter(
            organization=request.user.organization,
            current_stock__lte=10  # or use min_stock_level field if you have it
        ).count()

        # MRP shortages – if you have MRPRequirement model
        shortages = 0  # replace with real count later
        # shortages = MRPRequirement.objects.filter(shortage__gt=0).count()

        data = {
            'low_stock_items': low_stock,
            'material_shortages': shortages,
            'pending_pos': 5,  # example – count open Purchase Orders
        }
        return Response(data)

from rest_framework import viewsets, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from django.db import IntegrityError
from rest_framework import serializers
import logging

from .models import Machine
from .serializers import MachineSerializer
from apps.hr.models import Employee

# Set up logging
logger = logging.getLogger(__name__)


class MachineViewSet(viewsets.ModelViewSet):
    """
    API endpoint for machines/work centers:
    - List: GET    /inventory/machines/
    - Create: POST /inventory/machines/
    - Retrieve: GET    /inventory/machines/<id>/
    - Update: PUT/PATCH /inventory/machines/<id>/
    - Delete: DELETE   /inventory/machines/<id>/
    """
    serializer_class = MachineSerializer
    permission_classes = [IsAuthenticated]

    # Required for ModelViewSet
    queryset = Machine.objects.none()  # ← placeholder, overridden below

    def get_queryset(self):
        """
        Only return machines from the user's organization
        """
        user = self.request.user
        organization = self._get_user_organization(user)
        
        if organization:
            return Machine.objects.filter(organization=organization)
        
        return Machine.objects.none()

    def _get_user_organization(self, user):
        """Helper method to get user's organization"""
        if hasattr(user, 'organization') and user.organization:
            return user.organization
        
        try:
            employee = Employee.objects.get(user=user)
            return employee.organization
        except Employee.DoesNotExist:
            return None
        except Exception as e:
            logger.error(f"Error getting user organization: {str(e)}")
            return None

    def get_object(self):
        """
        Override to enforce organization check on retrieve/update/delete
        """
        queryset = self.filter_queryset(self.get_queryset())
        pk = self.kwargs.get('pk')
        obj = get_object_or_404(queryset, pk=pk)
        self.check_object_permissions(self.request, obj)
        return obj

    def perform_create(self, serializer):
        user = self.request.user
        organization = self._get_user_organization(user)
        
        if not organization:
            logger.error(f"No organization found for user: {user.id if user else 'No user'}")
            raise PermissionDenied("No organization associated with this user")
        
        try:
            serializer.save(
                organization=organization,
                created_by=user
            )
        except IntegrityError as e:
            logger.error(f"IntegrityError in machine creation: {str(e)}")
            if 'unique constraint' in str(e).lower():
                raise serializers.ValidationError({
                    'code': 'A machine with this code already exists in your organization.'
                })
            raise
        except Exception as e:
            logger.error(f"Unexpected error in machine creation: {str(e)}")
            raise

    def perform_update(self, serializer):
        """
        Update machine with organization check
        """
        try:
            serializer.save(organization=self.get_object().organization)
        except Exception as e:
            logger.error(f"Error updating machine: {str(e)}")
            raise

    def perform_destroy(self, instance):
        """
        Check if machine can be deleted before removing
        """

        instance.delete()
from rest_framework.views import APIView
from rest_framework.response import Response
from django.db.models import Sum, Case, When, Value, DecimalField, F
from django.db.models.functions import Coalesce
from decimal import Decimal

from .models import StockLedger


# inventory/views.py

from django.db.models import Sum, Case, When, Value, DecimalField
from django.db.models.functions import Coalesce
from django.db.models import F
class DepartmentStockAPIView(APIView):
    def get(self, request):
        item_id = request.GET.get("item")
        department_id = request.GET.get("department")

        stock = StockLedger.objects.filter(
            item_id=item_id,
            department_id=department_id
        ).aggregate(
            stock=Coalesce(
                Sum(
                    Case(
                        When(transaction_type='IN', then='quantity'),
                        When(transaction_type='OUT', then=-1 * F('quantity')),
                        default=Value(0),
                        output_field=DecimalField()
                    )
                ),
                Value(0),
                output_field=DecimalField()
            )
        )

        return Response({"stock": stock["stock"]})


User = get_user_model()


class MaterialTransferAPIView(APIView):
    """
    Combined endpoint for Material Transfer:
    - GET  → List all transfers (history)
    - POST → Create new material transfer
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        """
        GET /api/inventory/material-transfer/
        Returns list of department transfers for history
        """
        org = getattr(request.user, 'organization', None)
        if not org:
            return Response({"error": "Organization not found for user"}, status=400)

        transfers = DepartmentTransaction.objects.filter(
            organization=org
        ).select_related(
            'item', 'current_department', 'next_department', 'created_by'
        ).order_by('-created_at')

        data = []
        for t in transfers:
            sent_by_name = (
                f"{t.created_by.first_name} {t.created_by.last_name}".strip()
                if t.created_by else "—"
            )

            data.append({
                "id": t.id,
                "created_at": t.created_at.isoformat(),
                "from_department_name": t.current_department.name if t.current_department else "—",
                "to_department_name": t.next_department.name if t.next_department else "—",
                "item_name": t.item.name if t.item else "—",
                "quantity": str(t.quantity),
                "sent_by_name": sent_by_name,
                "status": t.status,
            })

        return Response(data)

    def post(self, request):
        """
        POST /api/inventory/material-transfer/
        Creates a new department transfer + stock ledger entries
        """
        data = request.data
        user = request.user
        org = getattr(user, 'organization', None)

        if not org:
            return Response({"error": "Organization not found for user"}, status=400)

        required_fields = ['from_department', 'to_department', 'item', 'quantity']
        for field in required_fields:
            if field not in data or not data[field]:
                return Response({"error": f"{field} is required"}, status=400)

        try:
            from_dept_id = int(data['from_department'])
            to_dept_id   = int(data['to_department'])
            item_id      = int(data['item'])
            qty          = Decimal(str(data['quantity']))

            if qty <= 0:
                return Response({"error": "Quantity must be positive"}, status=400)

            from_dept = get_object_or_404(Department, id=from_dept_id, organization=org)
            to_dept   = get_object_or_404(Department, id=to_dept_id, organization=org)
            item      = get_object_or_404(Item, id=item_id, organization=org)

            # Check available stock in source department
            current_stock = item.get_department_stock(department_id=from_dept.id)
            if qty > current_stock:
                return Response(
                    {"error": f"Insufficient stock in {from_dept.name}. Available: {current_stock}"},
                    status=400
                )

            with transaction.atomic():
                # Create the transfer record
                transfer = DepartmentTransaction.objects.create(
                    organization=org,
                    item=item,
                    current_department=from_dept,
                    next_department=to_dept,
                    quantity=qty,
                    created_by=user,
                    status="completed",  # change to "pending" if approval needed
                    completed_at=timezone.now(),
                )

                # Stock movement: OUT from source
                StockLedger.objects.create(
                    item=item,
                    quantity=qty,
                    transaction_type='OUT',
                    department=from_dept,
                    reference=f"Transfer #{transfer.id} to {to_dept.name}",
                    created_by=user,
                )

                # Stock movement: IN to destination
                StockLedger.objects.create(
                    item=item,
                    quantity=qty,
                    transaction_type='IN',
                    department=to_dept,
                    reference=f"Transfer #{transfer.id} from {from_dept.name}",
                    created_by=user,
                )

            # Prepare success response (for slip / modal)
            sent_by_name = (
                f"{user.first_name} {user.last_name}".strip()
                or user.username
                or "System User"
            )

            return Response({
                "id": transfer.id,
                "from_department_name": from_dept.name,
                "to_department_name": to_dept.name,
                "item_name": item.name,
                "quantity": str(qty),
                "sent_by_name": sent_by_name,
                "created_at": transfer.created_at.isoformat(),
                "message": "Material transfer completed successfully"
            }, status=status.HTTP_201_CREATED)

        except (ValueError, Department.DoesNotExist, Item.DoesNotExist) as e:
            return Response({"error": str(e)}, status=400)
        except Exception as e:
            return Response({"error": "Server error during transfer"}, status=500)
class ItemDepartmentStockView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, item_id, dept_id):
        try:
            item = Item.objects.get(id=item_id, organization=request.user.organization)
        except Item.DoesNotExist:
            return Response({"error": "Item not found"}, status=404)

        stock = item.get_department_stock(dept_id)

        return Response({
            "item_id": item.id,
            "item_name": item.name,
            "department_id": dept_id,
            "available_stock": float(stock)
        })
class DispatchViewSet(ModelViewSet):
    serializer_class = DispatchSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Dispatch.objects.filter(
            organization=self.request.user.organization
        ).order_by('-id')

    def perform_create(self, serializer):
        serializer.save(
            organization=self.request.user.organization,
            created_by=self.request.user
        )

    @action(detail=True, methods=['post'])
    def confirm_dispatch(self, request, pk=None):
        dispatch = self.get_object()

        if dispatch.status != 'draft':
            return Response(
                {"error": "Dispatch already confirmed"},
                status=status.HTTP_400_BAD_REQUEST
            )

        FINISHED_GOODS_DEPARTMENT_ID = 13  # ✅ correct

        try:
            with transaction.atomic():
                for dispatch_item in dispatch.items.all():
                    item = dispatch_item.item

                    # ✅ STOCK CALCULATION (IN - OUT)
                    stock = StockLedger.objects.filter(
                        item=item,
                        department_id=FINISHED_GOODS_DEPARTMENT_ID
                    ).aggregate(
                        stock=Coalesce(
                            Sum(
                                Case(
                                    When(transaction_type='IN', then=F('quantity')),
                                    When(transaction_type='OUT', then=-F('quantity')),
                                    default=Value(0),
                                    output_field=DecimalField()
                                )
                            ),
                            Value(0),
                            output_field=DecimalField()
                        )
                    )["stock"]

                    available_stock = stock or 0

                    print(f"{item.name} → FG Stock: {available_stock}")

                    # ❌ STOCK VALIDATION
                    if dispatch_item.dispatch_qty > available_stock:
                        return Response({
                            "error": f"Insufficient stock for {item.name}. Available: {available_stock}, Required: {dispatch_item.dispatch_qty}"
                        }, status=status.HTTP_400_BAD_REQUEST)

                    # ✅ STOCK OUT ENTRY
                    StockLedger.objects.create(
                        item=item,
                        quantity=dispatch_item.dispatch_qty,
                        transaction_type='OUT',
                        department_id=FINISHED_GOODS_DEPARTMENT_ID,
                        reference=f"DC-{dispatch.dc_number}",
                        created_by=request.user,
                    )

                    # ✅ UPDATE SALES ORDER ITEM
                    if dispatch.sales_order:
                        try:
                            so_item = SalesOrderItem.objects.get(
                                sales_order=dispatch.sales_order,
                                product=item
                            )
                            so_item.quantity -= dispatch_item.dispatch_qty
                            so_item.save(update_fields=['quantity'])
                        except SalesOrderItem.DoesNotExist:
                            pass

                # ✅ UPDATE DISPATCH STATUS
                dispatch.status = 'dispatched'
                dispatch.save(update_fields=['status'])

            dispatch.refresh_from_db()

            # ===================== DC DATA =====================
            org = request.user.organization
            gst_settings = GSTSettings.objects.first()
            dispatch.refresh_from_db()

            # ✅ ADD DEBUG HERE
            org = request.user.organization
            gst_settings = GSTSettings.objects.first()

            print("====== DEBUG START ======")
            print("USER:", request.user)
            print("ORG ID:", org.id)
            print("ORG NAME:", org.name)
            print("ORG ADDRESS:", org.address)
            print("GST ADDRESS:", gst_settings.address if gst_settings else None)
            print("DISPATCH ORG ID:", dispatch.organization.id)
            print("====== DEBUG END ======")


            # ===================== DC DATA =====================
            org = request.user.organization

            gst_settings = GSTSettings.objects.last()   # only for GST

            dc_data = {
                "dc_number": dispatch.dc_number,
                "dc_date": dispatch.dispatch_date.strftime("%d-%m-%Y"),
                "sales_order_number": getattr(
                    dispatch.sales_order,
                    "order_number",
                    f"SO-{dispatch.sales_order.id}"
                ) if dispatch.sales_order else "",
                # ✅ USE ORGANIZATION ONLY
                "company_name": org.name,
                "company_address": org.address if org.address else "",
                "company_gstin": gst_settings.gstin if gst_settings else "",

                # ✅ CUSTOMER
                "customer_name": dispatch.customer_name,
                "customer_address": dispatch.customer_address,
                "customer_gst": dispatch.customer_gst or "",

                # ✅ EXTRA
                "vehicle_number": dispatch.vehicle_number or "",
                "transporter_name": dispatch.transporter_name or "",

                "items": [
                    {
                        "name": itm.item.name,
                        "code": itm.item.code,
                        "quantity": float(itm.dispatch_qty),
                        "uom": itm.item.uom,
                    }
                    for itm in dispatch.items.all()
                ]
        }

            return Response({
                "message": "Dispatch successful",
                "dc_data": dc_data
            })

        except Exception as e:
            import traceback
            print("ERROR:", str(e))
            print(traceback.format_exc())

            return Response(
                {"error": str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
from rest_framework.views import APIView
from rest_framework.response import Response
from django.db.models import Sum, Case, When, Value, DecimalField, F
from django.db.models.functions import Coalesce
from .models import StockLedger


class AllDepartmentStockView(APIView):
    def get(self, request):
        data = (
            StockLedger.objects
            .values("item", "department")
            .annotate(
                stock=Coalesce(
                    Sum(
                        Case(
                            When(transaction_type='IN', then=F('quantity')),
                            When(transaction_type='OUT', then=-F('quantity')),
                            default=Value(0),
                            output_field=DecimalField()
                        )
                    ),
                    Value(0),
                    output_field=DecimalField()
                )
            )
        )
        return Response(data)

class SalesOrdersByItemAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, item_id):
        organization = getattr(request.user, 'organization', None)
        if not organization:
            return Response({"error": "Organization not found"}, status=400)

        try:
            item = Item.objects.get(id=item_id, organization=organization)
        except Item.DoesNotExist:
            return Response({"error": "Item not found"}, status=404)

        # Correct lookup using 'product' field from SalesOrderItem
        sales_orders = SalesOrder.objects.filter(
            organization=organization,
            status__in=['draft', 'confirmed', 'processing', 'open'],   # Your actual open statuses
            items__product=item,                                       # ← Correct: items__product
        ).distinct().prefetch_related('items')

        data = []
        for so in sales_orders:
            line_item = so.items.filter(product=item).first()          # ← Use 'product'
            if not line_item:
                continue

            ordered_qty = float(getattr(line_item, 'quantity', 0))     # Your model uses 'quantity'
            # dispatched_qty is not present in your model yet, so we use 0 for now
            dispatched_qty = 0.0
            pending_qty = ordered_qty - dispatched_qty

            if pending_qty <= 0:
                continue

            data.append({
                "id": so.id,
                "so_number": getattr(so, 'order_number', f"SO-{so.id}"),
                "customer_name": getattr(so.customer, 'full_name', so.customer.__str__() if so.customer else ''),
                "customer_address": getattr(so, 'shipping_address', getattr(so, 'billing_address', '')),
                "customer_gst": getattr(so.customer, 'gstin', '') if so.customer else '',
                "item_id": item.id,
                "ordered_qty": ordered_qty,
                "pending_qty": pending_qty,
                "unit": getattr(item, 'uom', ''),
            })

        return Response(data)

class CustomerListAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        organization = getattr(request.user, 'organization', None)
        if not organization:
            return Response({"error": "Organization not found"}, status=400)

        customers = Customer.objects.filter(
            organization=organization
        ).order_by('full_name')          # ← Changed from 'name' to 'full_name'

        data = []
        for c in customers:
            data.append({
                "id": c.id,
                "name": c.full_name,                    # ← Use full_name for display
                "address": c.billing_address or c.shipping_address or "",   # Prefer billing, fallback to shipping
                "gst": getattr(c, 'gstin', ''),         # Most common GST field name in Indian ERPs
            })

        return Response(data)
from rest_framework.views import APIView
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.db import transaction

from .models import PurchaseReturn
from .serializers import PurchaseReturnSerializer


class PurchaseReturnView(APIView):

    def get(self, request):
        org = request.user.organization
        returns = PurchaseReturn.objects.filter(
            organization=org
        ).select_related('vendor', 'invoice').prefetch_related('items__item').order_by('-return_date')

        serializer = PurchaseReturnSerializer(returns, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = PurchaseReturnSerializer(
            data=request.data, 
            context={'request': request}
        )

        if serializer.is_valid():
            try:
                with transaction.atomic():
                    purchase_return = serializer.save()

                    # Reduce the payable on original invoice
                    invoice = purchase_return.invoice
                    invoice.total_amount = (invoice.total_amount or 0) - (purchase_return.total_amount or 0)
                    invoice.save()

                return Response({
                    "message": "Purchase Return Created Successfully",
                    "debit_note_number": purchase_return.debit_note_number,
                    "id": purchase_return.id
                }, status=status.HTTP_201_CREATED)

            except Exception as e:
                return Response({"error": str(e)}, status=400)

        return Response(serializer.errors, status=400)
# ====================== VENDOR LEDGER ======================
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.db.models import Sum, F, Value, DecimalField
from django.db.models.functions import Coalesce
from decimal import Decimal
from apps.finance.models.vendor import Vendor

class VendorLedgerAPIView(APIView): 
    permission_classes = [IsAuthenticated]

    def get(self, request, vendor_id=None):
        org = request.user.organization

        # Get vendor_id from URL or query params
        if not vendor_id:
            vendor_id = request.query_params.get('vendor_id')

        if not vendor_id:
            return Response({"error": "vendor_id is required"}, status=400)

        try:
            vendor = Vendor.objects.get(id=vendor_id, organization=org)
        except Vendor.DoesNotExist:
            return Response({"error": "Vendor not found"}, status=404)

        transactions = []

        # 1. Purchase Invoices → Debit (We owe vendor)
        invoices = VendorInvoice.objects.filter(
            organization=org,
            vendor=vendor
        ).order_by('invoice_date')

        for inv in invoices:
            transactions.append({
                "date": inv.invoice_date,
                "particulars": f"Purchase Invoice - {inv.invoice_number}",
                "reference": inv.invoice_number,
                "debit": float(inv.total_amount or 0),
                "credit": 0.0,
                "type": "invoice"
            })

        # 2. Purchase Returns → Credit (Vendor owes us)
        returns = PurchaseReturn.objects.filter(
            organization=org,
            vendor=vendor
        ).order_by('return_date')

        for ret in returns:
            transactions.append({
                "date": ret.return_date,
                "particulars": f"Purchase Return - {ret.debit_note_number}",
                "reference": ret.debit_note_number,
                "debit": 0.0,
                "credit": float(ret.total_amount or 0),
                "type": "return"
            })

        # 3. Payments → Credit
        payments = VendorPayment.objects.filter(
            invoice__organization=org,
            invoice__vendor=vendor
        ).select_related('invoice').order_by('payment_date')

        for pay in payments:
            transactions.append({
                "date": pay.payment_date,
                "particulars": f"Payment Received - {getattr(pay, 'payment_number', 'Payment')}",
                "reference": getattr(pay, 'payment_number', ''),
                "debit": 0.0,
                "credit": float(pay.amount or 0),
                "type": "payment"
            })

        # Sort transactions by date
        transactions.sort(key=lambda x: x['date'])

        # Calculate running balance
        running_balance = Decimal('0.00')
        ledger_entries = []

        for t in transactions:
            running_balance += Decimal(str(t['debit'])) - Decimal(str(t['credit']))

            ledger_entries.append({
                "date": t['date'].strftime("%d-%m-%Y"),
                "particulars": t['particulars'],
                "reference": t['reference'],
                "debit": round(t['debit'], 2),
                "credit": round(t['credit'], 2),
                "balance": round(float(running_balance), 2),
            })

        # Summary
        total_debit = sum(t['debit'] for t in transactions)
        total_credit = sum(t['credit'] for t in transactions)
        closing_balance = total_debit - total_credit

        return Response({
            "vendor": {
                "id": vendor.id,
                "name": vendor.name,
                "gstin": getattr(vendor, 'gstin', ''),
                "mobile": getattr(vendor, 'mobile', ''),
            },
            "transactions": ledger_entries,
            "summary": {
                "total_debit": round(float(total_debit), 2),
                "total_credit": round(float(total_credit), 2),
                "closing_balance": round(float(closing_balance), 2),
                "balance_type": "Dr" if closing_balance > 0 else "Cr" if closing_balance < 0 else "Nil"
            }
        })

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status
from datetime import date, datetime, timedelta
from decimal import Decimal
from django.db.models import Sum, Case, When, F, Value, DecimalField, IntegerField
from django.db.models.functions import Coalesce

from .models import Item, StockLedger, PurchaseOrderItem




from datetime import datetime, date, timedelta
from decimal import Decimal

from django.db.models import (
    Sum, Case, When, Value, F,
    DecimalField, Q
)
from django.db.models.functions import Coalesce

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from apps.inventory.models import (
    Item,
    GRNItem,
    StockLedger,
    PurchaseOrderItem,
)


class DailyProductReportAPI(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        # ---------------------------------
        # 1. REPORT DATE
        # ---------------------------------

        date_str = request.query_params.get("date")

        if date_str:
            try:
                report_date = datetime.strptime(
                    date_str, "%Y-%m-%d"
                ).date()

            except ValueError:
                return Response(
                    {
                        "error": "Invalid date format. Use YYYY-MM-DD"
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )
        else:
            report_date = date.today()

        previous_day = report_date - timedelta(days=1)

        organization = getattr(
            request.user, "organization", None
        )

        if not organization:
            return Response(
                {"error": "Organization not found"},
                status=status.HTTP_400_BAD_REQUEST
            )

        ZERO = Decimal("0.00")

        DECIMAL_FIELD = DecimalField(
            max_digits=20,
            decimal_places=2
        )

        # ---------------------------------
        # 2. LEDGER CALCULATION FUNCTION
        # ---------------------------------

        def get_ledger_total(queryset):

            result = queryset.aggregate(
                total=Coalesce(
                    Sum(
                        Case(
                            When(
                                transaction_type="IN",
                                then=F("quantity")
                            ),
                            When(
                                transaction_type="OUT",
                                then=-F("quantity")
                            ),
                            When(
                                transaction_type="ADJ",
                                then=F("quantity")
                            ),
                            default=Value(ZERO),
                            output_field=DECIMAL_FIELD
                        )
                    ),
                    Value(ZERO),
                    output_field=DECIMAL_FIELD
                )
            )

            return result["total"] or ZERO

        # ---------------------------------
        # 3. GRN PURCHASE CALCULATION
        # ---------------------------------

        def get_grn_purchase(item, start_date, end_date):

            """
            Calculate approved GRN quantity
            using GRN received_date.

            Do not use StockLedger.created_at
            for GRN purchase calculation.
            """

            result = GRNItem.objects.filter(
                grn__organization=organization,
                grn__status="approved",
                grn__received_date__gte=start_date,
                grn__received_date__lte=end_date,
                item=item
            ).aggregate(
                total=Coalesce(
                    Sum("received_qty"),
                    Value(ZERO),
                    output_field=DECIMAL_FIELD
                )
            )

            return result["total"] or ZERO

        # ---------------------------------
        # 4. ITEMS
        # ---------------------------------

        items = Item.objects.filter(
            organization=organization
        ).order_by("name")

        report_data = []

        # ---------------------------------
        # 5. ITEM-WISE REPORT
        # ---------------------------------

        for item in items:

            item_ledger = StockLedger.objects.filter(
                item=item
            )

            # ---------------------------------
            # A. OPENING STOCK
            # Previous day closing stock
            # ---------------------------------

            # Exclude GRN ledger entries because
            # approved GRNItem quantities are
            # calculated separately.

            previous_ledger = item_ledger.filter(
                created_at__date__lte=previous_day
            ).exclude(
                reference__startswith="GRN-"
            )

            opening_ledger_qty = get_ledger_total(
                previous_ledger
            )

            # Previous approved GRN purchases

            previous_grn_qty = get_grn_purchase(
                item,
                date.min,
                previous_day
            )

            opening = (
                opening_ledger_qty
                + previous_grn_qty
            )

            # ---------------------------------
            # B. TODAY'S PURCHASE / GRN
            # ---------------------------------

            purchase_qty = get_grn_purchase(
                item,
                report_date,
                report_date
            )

            # ---------------------------------
            # C. TODAY'S SALES / DISPATCH
            # ---------------------------------

            sales_qty = StockLedger.objects.filter(
                item=item,
                transaction_type="OUT",
                created_at__date=report_date,
            ).filter(
                Q(reference__startswith="DC-") |
                Q(reference__startswith="INV-")
            ).aggregate(
                total=Sum("quantity")
            )["total"] or Decimal("0")

            # ---------------------------------
            # D. TODAY'S PO ORDER QUANTITY
            # ---------------------------------

            po_qty = PurchaseOrderItem.objects.filter(
                purchase_order__organization=organization,
                purchase_order__created_at__date=report_date,
                purchase_order__status__in=[
                    "approved",
                    "closed"
                ],
                item=item
            ).aggregate(
                total=Coalesce(
                    Sum("ordered_qty"),
                    Value(ZERO),
                    output_field=DECIMAL_FIELD
                )
            )["total"] or ZERO

            # ---------------------------------
            # E. TODAY'S ADJUSTMENT
            # ---------------------------------

            adjustment_qty = get_ledger_total(
                item_ledger.filter(
                    created_at__date=report_date,
                    transaction_type="ADJ"
                )
            )

            # ---------------------------------
            # F. CLOSING STOCK
            # ---------------------------------

            closing = (
                opening
                + purchase_qty
                - sales_qty
                + adjustment_qty
            )

            # ---------------------------------
            # G. RESPONSE DATA
            # ---------------------------------

            report_data.append({

                "item_id": item.id,

                "code": item.code,

                "name": item.name,

                "uom": item.uom,

                "category": item.get_category_display(),

                "opening_stock": float(opening),

                "po_qty": float(po_qty),

                "purchase_qty": float(purchase_qty),

                "sales_qty": float(sales_qty),

                "adjustment_qty": float(adjustment_qty),

                "closing_stock": float(closing),

            })

        # ---------------------------------
        # 6. FINAL RESPONSE
        # ---------------------------------

        return Response({

            "report_date": report_date.isoformat(),

            "count": len(report_data),

            "results": report_data

        }, status=status.HTTP_200_OK)
