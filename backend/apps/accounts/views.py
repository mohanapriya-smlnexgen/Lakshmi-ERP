
from django.contrib.auth import get_user_model
from django.middleware.csrf import get_token

from rest_framework import status, permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError

from apps.organizations.models import OrganizationUser

import logging

logger = logging.getLogger(__name__)
User = get_user_model()


# ==========================================
# LOGIN
# ==========================================

@api_view(['POST'])
@permission_classes([permissions.AllowAny])
def login_view(request):

    username = request.data.get('username')
    password = request.data.get('password')

    if not username or not password:
        return Response({
            'success': False,
            'error': 'Username and password are required'
        }, status=status.HTTP_400_BAD_REQUEST)

    try:
        # Find user using email or username
        user = User.objects.filter(email__iexact=username).first()

        if not user:
            user = User.objects.filter(username=username).first()

        if not user:
            return Response({
                'success': False,
                'error': 'Invalid credentials'
            }, status=status.HTTP_401_UNAUTHORIZED)

        if not user.is_active:
            return Response({
                'success': False,
                'error': 'Account is disabled'
            }, status=status.HTTP_403_FORBIDDEN)

        # Validate password
        if not user.check_password(password):
            return Response({
                'success': False,
                'error': 'Invalid credentials'
            }, status=status.HTTP_401_UNAUTHORIZED)

        # Generate JWT tokens
        refresh = RefreshToken.for_user(user)
        access = refresh.access_token

        # Get organization role
        org_user = OrganizationUser.objects.filter(
            user=user,
            is_active=True
        ).select_related('organization').first()

        org_role = org_user.role if org_user else None

        # Get organization
        organization = (
            org_user.organization if org_user
            else getattr(user, 'organization', None)
        )

        organization_data = None

        if organization:
            organization_data = {
                'id': organization.id,
                'name': organization.name,
                'subdomain': organization.subdomain,
                'type': organization.organization_type,
            }

        logger.info("JWT login successful for user: %s", user.email)

        return Response({
            'success': True,

            # IMPORTANT: Frontend saves these two tokens
            'access': str(access),
            'refresh': str(refresh),

            'user': {
                'id': user.id,
                'email': user.email,
                'first_name': user.first_name,
                'last_name': user.last_name,
                'role': user.role,
                'org_role': org_role,
                'is_verified': getattr(user, 'is_verified', True),
            },

            'organization': organization_data,
            'message': 'Login successful'

        }, status=status.HTTP_200_OK)

    except Exception as e:
        logger.exception("Login error")

        return Response({
            'success': False,
            'error': 'Login failed. Please try again.'
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


# ==========================================
# CURRENT USER
# ==========================================

@api_view(['GET'])
@permission_classes([permissions.IsAuthenticated])
def current_user_view(request):

    user = request.user

    org_user = OrganizationUser.objects.filter(
        user=user,
        is_active=True
    ).select_related('organization').first()

    org_role = org_user.role if org_user else None

    organization = (
        org_user.organization if org_user
        else getattr(user, 'organization', None)
    )

    organization_data = None

    if organization:
        organization_data = {
            'id': organization.id,
            'name': organization.name,
            'subdomain': organization.subdomain,
            'type': organization.organization_type,
        }

    return Response({
        'success': True,

        'user': {
            'id': user.id,
            'email': user.email,
            'first_name': user.first_name,
            'last_name': user.last_name,
            'role': user.role,
            'org_role': org_role,
            'is_verified': getattr(user, 'is_verified', True),
        },

        'organization': organization_data
    }, status=status.HTTP_200_OK)


# ==========================================
# LOGOUT
# ==========================================

@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def logout_view(request):

    refresh_token = request.data.get('refresh')

    try:
        if refresh_token:
            token = RefreshToken(refresh_token)
            token.blacklist()

        logger.info("User logged out: %s", request.user.email)

        return Response({
            'success': True,
            'message': 'Logout successful'
        }, status=status.HTTP_200_OK)

    except TokenError:
        return Response({
            'success': False,
            'error': 'Invalid or expired refresh token'
        }, status=status.HTTP_400_BAD_REQUEST)

    except Exception:
        logger.exception("Logout error")

        return Response({
            'success': False,
            'error': 'Logout failed'
        }, status=status.HTTP_400_BAD_REQUEST)


# ==========================================
# CSRF TOKEN (OPTIONAL)
# ==========================================

@api_view(['GET'])
@permission_classes([permissions.AllowAny])
def get_csrf_token(request):

    return Response({
        'csrfToken': get_token(request)
    })
