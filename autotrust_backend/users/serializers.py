from rest_framework import serializers
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

User = get_user_model()

class UserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)

    class Meta:
        model = User
        fields = ('id', 'username', 'password', 'email', 'role', 'phone')

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data.get('email', ''),
            password=validated_data['password'],
            role=validated_data.get('role', 'BUYER'),
            phone=validated_data.get('phone', '')
        )
        return user

DEMO_DEFAULT_ROLES = {
    'demo_seller': 'SELLER',
    'demo_mechanic': 'MECHANIC',
    'demo_buyer': 'BUYER',
}


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['role'] = user.role
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        default_role = DEMO_DEFAULT_ROLES.get(self.user.username)
        if default_role and self.user.role != default_role:
            self.user.role = default_role
            self.user.save(update_fields=['role'])
            refresh = self.get_token(self.user)
            data['refresh'] = str(refresh)
            data['access'] = str(refresh.access_token)
        data['user'] = UserSerializer(self.user).data
        return data
