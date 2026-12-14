import json
from rest_framework import serializers
from autotrust_backend.utils import resolve_media_url
from .models import Inspection
from vehicles.serializers import VehicleSerializer


class InspectionSerializer(serializers.ModelSerializer):
    vehicle_details = VehicleSerializer(source='vehicle', read_only=True)
    mechanic_name = serializers.ReadOnlyField(source='mechanic.username')
    model_3d_url = serializers.SerializerMethodField()

    class Meta:
        model = Inspection
        fields = '__all__'
        read_only_fields = (
            'mechanic',
            'status',
            'created_at',
            'engine_score',
            'transmission_score',
            'exterior_score',
            'interior_score',
            'electrical_score',
            'mechanic_notes',
            'model_3d',
            'damage_highlights',
        )

    def get_model_3d_url(self, obj):
        return resolve_media_url(obj.model_3d, self.context.get('request'))


class MechanicInspectionSerializer(serializers.ModelSerializer):
    vehicle_details = VehicleSerializer(source='vehicle', read_only=True)
    mechanic_name = serializers.ReadOnlyField(source='mechanic.username')
    model_3d_url = serializers.SerializerMethodField()

    class Meta:
        model = Inspection
        fields = '__all__'
        read_only_fields = ('vehicle', 'mechanic', 'created_at')

    def get_model_3d_url(self, obj):
        return resolve_media_url(obj.model_3d, self.context.get('request'))

    def validate_model_3d(self, value):
        if value and not value.name.lower().endswith(('.glb', '.gltf')):
            raise serializers.ValidationError("Only .glb or .gltf 3D model files are supported.")
        return value

    def validate_damage_highlights(self, value):
        # Accept JSON strings cleanly when submitted inside multipart/form-data
        if isinstance(value, str):
            try:
                value = json.loads(value) if value.strip() else []
            except json.JSONDecodeError as exc:
                raise serializers.ValidationError("Invalid JSON format for damage_highlights.") from exc
        if not isinstance(value, list):
            raise serializers.ValidationError("damage_highlights must be a list of highlight objects.")
        return value
