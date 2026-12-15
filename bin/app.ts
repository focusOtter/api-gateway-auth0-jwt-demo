import { App } from 'aws-cdk-lib';
import { ApiGatewayAuth0JwtStack } from '../lib/api-gateway-auth0-jwt-stack';

const app = new App();
new ApiGatewayAuth0JwtStack(app, 'ApiGatewayAuth0JwtDemoStack');
