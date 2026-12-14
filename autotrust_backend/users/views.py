from rest_framework import generics, permissions
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.views import TokenObtainPairView
from .serializers import UserSerializer, CustomTokenObtainPairSerializer
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()

class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    permission_classes = (permissions.AllowAny,)
    serializer_class = UserSerializer

class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer

class UserProfileView(APIView):
    permission_classes = (permissions.IsAuthenticated,)

    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data)

    def patch(self, request):
        user = request.user
        role = request.data.get('role')

        if user.role in ['BUYER', 'SELLER']:
            allowed_targets = ['BUYER', 'SELLER']
        elif user.role == 'ADMIN':
            allowed_targets = ['BUYER', 'SELLER', 'MECHANIC']
        else:
            return Response(
                {"error": "Mechanic accounts cannot switch to buyer or seller roles."},
                status=403
            )

        if role in allowed_targets:
            user.role = role
            user.save()

            refresh = RefreshToken.for_user(user)
            refresh['role'] = user.role

            return Response({
                'message': 'Role updated successfully',
                'access': str(refresh.access_token),
                'refresh': str(refresh),
                'user': UserSerializer(user).data
            })
        return Response({"error": "Role switch not permitted for your account."}, status=403)
