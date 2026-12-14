import json
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from vehicles.models import Vehicle, VehicleImage
from inspections.models import Inspection
from transactions.models import Offer
from inspections.ai_engine import calculate_ai_valuation

User = get_user_model()

class AutoTrustComprehensiveTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.seller = User.objects.create_user(username='seller_test', password='password123', role='SELLER')
        self.buyer = User.objects.create_user(username='buyer_test', password='password123', role='BUYER')
        self.mechanic = User.objects.create_user(username='mechanic_test', password='password123', role='MECHANIC')

        self.vehicle = Vehicle.objects.create(
            seller=self.seller,
            brand='Honda',
            model='City',
            variant='ZX',
            manufacturing_year=2021,
            registration_year=2021,
            fuel_type='Petrol',
            transmission='Automatic',
            mileage=35000,
            color='White',
            number_of_owners=1,
            location='Mumbai',
            asking_price=1200000.00
        )

    def test_marketplace_listing_unverified(self):
        """Unverified vehicles should not appear in public marketplace listing."""
        response = self.client.get('/api/vehicles/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 0)

    def test_ai_valuation_engine_and_verification(self):
        """Simulate mechanic completing inspection and verify AI engine output."""
        inspection = Inspection.objects.create(
            vehicle=self.vehicle,
            mechanic=self.mechanic,
            status='IN_PROGRESS',
            engine_score=92,
            transmission_score=90,
            electrical_score=94,
            exterior_score=88,
            interior_score=90,
            mechanic_notes='Excellent mechanical condition.'
        )

        ai_result = calculate_ai_valuation(self.vehicle, inspection)
        self.assertGreaterEqual(ai_result['trust_score'], 70)
        self.assertTrue(ai_result['is_verified'])
        self.assertGreater(ai_result['fair_market_value'], 0)

        # Apply update via API
        self.client.force_authenticate(user=self.mechanic)
        update_response = self.client.put(f'/api/inspections/mechanic/{inspection.id}/', {
            'status': 'COMPLETED',
            'engine_score': 92,
            'transmission_score': 90,
            'electrical_score': 94,
            'exterior_score': 88,
            'interior_score': 90,
            'mechanic_notes': 'Verified test drive.'
        })
        self.assertEqual(update_response.status_code, 200)

        self.vehicle.refresh_from_db()
        self.assertTrue(self.vehicle.is_verified)
        self.assertIsNotNone(self.vehicle.trust_score)

        # Now vehicle should be visible on public marketplace
        marketplace_res = self.client.get('/api/vehicles/')
        self.assertEqual(len(marketplace_res.data), 1)

    def test_buyer_offer_workflow(self):
        """Test buyer submitting offer and seller accepting it."""
        self.client.force_authenticate(user=self.buyer)
        offer_res = self.client.post('/api/transactions/make-offer/', {
            'vehicle': self.vehicle.id,
            'offer_amount': '1150000.00',
            'message': 'Ready to buy immediately'
        })
        self.assertEqual(offer_res.status_code, 201)
        offer_id = offer_res.data['id']

        # Seller accepts offer
        self.client.force_authenticate(user=self.seller)
        accept_res = self.client.patch(f'/api/transactions/manage/{offer_id}/', {
            'status': 'ACCEPTED'
        })
        self.assertEqual(accept_res.status_code, 200)
        self.assertEqual(accept_res.data['status'], 'ACCEPTED')

    def test_mechanic_3d_model_upload_and_role_restriction(self):
        """Only mechanics can upload 3D scans and damage highlights; buyers/sellers can read them."""
        inspection = Inspection.objects.create(
            vehicle=self.vehicle,
            mechanic=self.mechanic,
            status='IN_PROGRESS',
        )

        highlights = [
            {
                'id': 'dmg-1',
                'part': 'Front Bumper',
                'severity': 'MODERATE',
                'note': 'Visible scuff mark on front bumper corner.',
                'repair_cost': 2500,
                'position': [0.4, 0.36, 2.02],
            }
        ]
        fake_glb = SimpleUploadedFile('scan.glb', b'glTF\x02\x00\x00\x00', content_type='model/gltf-binary')

        # Non-mechanics (Buyer & Seller) must be blocked from uploading/editing 3D inspection data
        for non_mech in (self.buyer, self.seller):
            self.client.force_authenticate(user=non_mech)
            blocked_res = self.client.put(f'/api/inspections/mechanic/{inspection.id}/', {
                'status': 'COMPLETED',
                'damage_highlights': json.dumps(highlights),
            })
            self.assertEqual(blocked_res.status_code, 403)

        # Mechanic uploads .glb 3D model & damage highlights
        self.client.force_authenticate(user=self.mechanic)
        upload_res = self.client.put(
            f'/api/inspections/mechanic/{inspection.id}/',
            {
                'status': 'COMPLETED',
                'engine_score': 90,
                'transmission_score': 89,
                'electrical_score': 92,
                'exterior_score': 82,
                'interior_score': 91,
                'mechanic_notes': '3D scan uploaded with front bumper scuff marker.',
                'damage_highlights': json.dumps(highlights),
                'model_3d': fake_glb,
            },
            format='multipart',
        )
        self.assertEqual(upload_res.status_code, 200)
        self.assertTrue(upload_res.data['model_3d_url'].endswith('.glb'))
        self.assertEqual(len(upload_res.data['damage_highlights']), 1)

        # Clean up uploaded test file
        inspection.refresh_from_db()
        if inspection.model_3d:
            inspection.model_3d.delete(save=False)

        # Buyer / Seller reads vehicle detail and receives 3D inspection payload
        self.client.force_authenticate(user=self.buyer)
        detail_res = self.client.get(f'/api/vehicles/{self.vehicle.id}/')
        self.assertEqual(detail_res.status_code, 200)
        latest = detail_res.data['latest_inspection']
        self.assertIsNotNone(latest)
        self.assertTrue(latest['model_3d_url'].endswith('.glb'))
        self.assertEqual(latest['damage_highlights'][0]['part'], 'Front Bumper')

    def test_role_switch_restrictions(self):
        """Buyers/sellers can switch between BUYER and SELLER only; mechanics cannot switch."""
        self.client.force_authenticate(user=self.buyer)
        self.assertEqual(self.client.patch('/api/users/profile/', {'role': 'SELLER'}).status_code, 200)
        self.assertEqual(self.client.patch('/api/users/profile/', {'role': 'BUYER'}).status_code, 200)
        self.assertEqual(self.client.patch('/api/users/profile/', {'role': 'MECHANIC'}).status_code, 403)

        self.client.force_authenticate(user=self.mechanic)
        self.assertEqual(self.client.patch('/api/users/profile/', {'role': 'BUYER'}).status_code, 403)
        self.assertEqual(self.client.patch('/api/users/profile/', {'role': 'SELLER'}).status_code, 403)

    def test_demo_login_restores_expected_role(self):
        """Demo accounts restore their canonical role on fresh login even if previously altered."""
        demo_seller = User.objects.create_user(username='demo_seller', password='password123', role='MECHANIC')
        demo_mechanic = User.objects.create_user(username='demo_mechanic', password='password123', role='SELLER')

        res_seller = self.client.post('/api/users/login/', {'username': 'demo_seller', 'password': 'password123'})
        self.assertEqual(res_seller.status_code, 200)
        self.assertEqual(res_seller.data['user']['role'], 'SELLER')
        demo_seller.refresh_from_db()
        self.assertEqual(demo_seller.role, 'SELLER')

        res_mech = self.client.post('/api/users/login/', {'username': 'demo_mechanic', 'password': 'password123'})
        self.assertEqual(res_mech.status_code, 200)
        self.assertEqual(res_mech.data['user']['role'], 'MECHANIC')
        demo_mechanic.refresh_from_db()
        self.assertEqual(demo_mechanic.role, 'MECHANIC')
