import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiGatewayAuth0JwtStack } from '../lib/api-gateway-auth0-jwt-stack';

const context = {
  auth0Issuer: 'https://demo-showcase.us.auth0.com/',
  auth0Audience: 'https://reinvent-webinar-api.focusotter.com',
  allowedOrigins: 'https://river.example, http://localhost:3000',
};

afterEach(() => vi.unstubAllEnvs());

describe('API Gateway Auth0 JWT stack', () => {
  it('requires explicit Auth0 configuration', () => {
    vi.stubEnv('AUTH0_ISSUER', '');
    vi.stubEnv('AUTH0_AUDIENCE', '');
    expect(() => new ApiGatewayAuth0JwtStack(new App(), 'Missing')).toThrow('AUTH0_ISSUER and AUTH0_AUDIENCE are required');
  });

  it('rejects an issuer without a trailing slash', () => {
    vi.stubEnv('AUTH0_ISSUER', 'https://demo-showcase.us.auth0.com');
    vi.stubEnv('AUTH0_AUDIENCE', 'https://reinvent-webinar-api.focusotter.com');
    expect(() => new ApiGatewayAuth0JwtStack(new App(), 'BadIssuer')).toThrow('trailing slash');
  });

  it('configures the JWT authorizer, CORS, routes, and scopes', () => {
    const template = Template.fromStack(new ApiGatewayAuth0JwtStack(new App({ context }), 'Test'));

    template.resourceCountIs('AWS::ApiGatewayV2::Authorizer', 1);
    template.hasResourceProperties('AWS::ApiGatewayV2::Authorizer', {
      Name: 'auth0-jwt',
      AuthorizerType: 'JWT',
      IdentitySource: ['$request.header.Authorization'],
      JwtConfiguration: {
        Issuer: context.auth0Issuer,
        Audience: [context.auth0Audience],
      },
    });
    template.hasResourceProperties('AWS::ApiGatewayV2::Api', {
      Name: 'auth0-jwt-otter-demo',
      CorsConfiguration: {
        AllowOrigins: ['https://river.example', 'http://localhost:3000'],
        AllowMethods: ['GET', 'POST', 'OPTIONS'],
        AllowHeaders: ['authorization', 'content-type'],
        MaxAge: 3600,
      },
    });
    template.hasResourceProperties('AWS::Lambda::Function', {
      Runtime: 'nodejs22.x',
      MemorySize: 256,
      Timeout: 10,
    });
    template.hasResourceProperties('AWS::Logs::LogGroup', { RetentionInDays: 7 });
    template.hasResourceProperties('AWS::Lambda::Function', {
      Environment: { Variables: { ALLOWED_ORIGINS: 'https://river.example,http://localhost:3000' } },
    });
    template.resourceCountIs('AWS::ApiGateway::Authorizer', 1);
    template.hasResourceProperties('AWS::ApiGateway::Authorizer', {
      Name: 'auth0-jwt',
      Type: 'JWT',
      IdentitySource: 'method.request.header.Authorization',
      JwtConfiguration: {
        DefaultAlgorithms: ['RS256'],
        Issuers: [{ Issuer: context.auth0Issuer, Audiences: [context.auth0Audience] }],
      },
    });
    template.hasResourceProperties('AWS::ApiGateway::RestApi', {
      Name: 'auth0-jwt-otter-rest-demo',
    });

    const gatewayResponses = Object.values(template.findResources('AWS::ApiGateway::GatewayResponse')).map(resource => resource.Properties);
    expect(gatewayResponses).toHaveLength(2);
    for (const responseType of ['UNAUTHORIZED', 'ACCESS_DENIED']) {
      expect(gatewayResponses.find(response => response.ResponseType === responseType)?.ResponseParameters).toMatchObject({
        'gatewayresponse.header.Access-Control-Allow-Origin': `'https://river.example'`,
        'gatewayresponse.header.Vary': `'Origin'`,
      });
    }

    const restMethods = Object.values(template.findResources('AWS::ApiGateway::Method')).map(resource => resource.Properties);
    const restBusinessMethods = restMethods.filter(method => method.HttpMethod !== 'OPTIONS');
    expect(restBusinessMethods).toHaveLength(4);
    expect(restBusinessMethods.filter(method => method.AuthorizationType === 'JWT')).toHaveLength(3);
    expect(restBusinessMethods.find(method => method.HttpMethod === 'GET' && method.AuthorizationType === 'NONE')).toMatchObject({ AuthorizationType: 'NONE' });
    expect(restBusinessMethods.find(method => method.HttpMethod === 'GET' && method.AuthorizationType === 'JWT' && !method.AuthorizationScopes)).toBeTruthy();
    expect(restBusinessMethods.find(method => method.HttpMethod === 'GET' && method.AuthorizationScopes?.[0] === 'read:items')).toBeTruthy();
    expect(restBusinessMethods.find(method => method.HttpMethod === 'POST')).toMatchObject({ AuthorizationType: 'JWT', AuthorizationScopes: ['write:items'] });

    const routes = Object.values(template.findResources('AWS::ApiGatewayV2::Route')).map(resource => resource.Properties);
    expect(routes).toHaveLength(4);
    expect(routes.find(route => route.RouteKey === 'GET /public')).toMatchObject({ AuthorizationType: 'NONE' });
    expect(routes.find(route => route.RouteKey === 'GET /public')).not.toHaveProperty('AuthorizerId');
    expect(routes.find(route => route.RouteKey === 'GET /auth/context')).toMatchObject({ AuthorizationType: 'JWT' });
    expect(routes.find(route => route.RouteKey === 'GET /auth/context')).not.toHaveProperty('AuthorizationScopes');
    expect(routes.find(route => route.RouteKey === 'GET /items')).toMatchObject({ AuthorizationType: 'JWT', AuthorizationScopes: ['read:items'] });
    expect(routes.find(route => route.RouteKey === 'POST /items')).toMatchObject({ AuthorizationType: 'JWT', AuthorizationScopes: ['write:items'] });
  });
});
