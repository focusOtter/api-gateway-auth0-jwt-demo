import { CfnOutput, Duration, RemovalPolicy, Stack, StackProps } from 'aws-cdk-lib';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import { CorsHttpMethod, HttpApi, HttpMethod } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';
import path from 'node:path';

export class ApiGatewayAuth0JwtStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const config = (envName: string, contextName: string): string =>
      String(process.env[envName] ?? this.node.tryGetContext(contextName) ?? '').trim();

    const issuer = config('AUTH0_ISSUER', 'auth0Issuer');
    const audience = config('AUTH0_AUDIENCE', 'auth0Audience');
    const allowedOrigins = (config('ALLOWED_ORIGINS', 'allowedOrigins') || 'http://localhost:3000')
      .split(',')
      .map(origin => origin.trim())
      .filter(Boolean);

    if (!issuer || !audience) {
      throw new Error('AUTH0_ISSUER and AUTH0_AUDIENCE are required as environment variables or CDK context.');
    }
    if (!/^https:\/\/[^/]+\/$/.test(issuer)) {
      throw new Error('AUTH0_ISSUER must be an https issuer URL with a trailing slash, for example https://tenant.us.auth0.com/.');
    }
    if (allowedOrigins.length === 0) {
      throw new Error('ALLOWED_ORIGINS must contain at least one exact origin.');
    }

    const logGroup = new LogGroup(this, 'OtterHandlerLogGroup', {
      retention: RetentionDays.ONE_WEEK,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const handler = new NodejsFunction(this, 'OtterHandler', {
      runtime: Runtime.NODEJS_22_X,
      entry: path.join(__dirname, '../lambda/handler.ts'),
      handler: 'handler',
      memorySize: 256,
      timeout: Duration.seconds(10),
      logGroup,
      environment: {
        ALLOWED_ORIGINS: allowedOrigins.join(','),
      },
      bundling: {
        minify: true,
        sourceMap: true,
      },
    });

    // Existing pattern: HTTP APIs have concise, high-level CDK authorizer support.
    const httpApi = new HttpApi(this, 'OtterHttpApi', {
      apiName: 'auth0-jwt-otter-demo',
      corsPreflight: {
        allowOrigins: allowedOrigins,
        allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST, CorsHttpMethod.OPTIONS],
        allowHeaders: ['authorization', 'content-type'],
        maxAge: Duration.hours(1),
      },
    });

    const httpAuthorizer = new HttpJwtAuthorizer('Auth0Jwt', issuer, {
      authorizerName: 'auth0-jwt',
      jwtAudience: [audience],
    });
    const httpIntegration = new HttpLambdaIntegration('OtterIntegration', handler);

    httpApi.addRoutes({
      path: '/public',
      methods: [HttpMethod.GET],
      integration: httpIntegration,
    });
    httpApi.addRoutes({
      path: '/auth/context',
      methods: [HttpMethod.GET],
      integration: httpIntegration,
      authorizer: httpAuthorizer,
    });
    httpApi.addRoutes({
      path: '/items',
      methods: [HttpMethod.GET],
      integration: httpIntegration,
      authorizer: httpAuthorizer,
      authorizationScopes: ['read:items'],
    });
    httpApi.addRoutes({
      path: '/items',
      methods: [HttpMethod.POST],
      integration: httpIntegration,
      authorizer: httpAuthorizer,
      authorizationScopes: ['write:items'],
    });

    // New release: REST APIs can validate the same OIDC JWTs natively.
    const restApi = new apigateway.RestApi(this, 'OtterRestApi', {
      restApiName: 'auth0-jwt-otter-rest-demo',
      deployOptions: { stageName: 'demo' },
    });

    const restCors = {
      allowOrigins: allowedOrigins,
      allowMethods: ['GET', 'POST', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
      maxAge: Duration.hours(1),
    };

    const restAuthorizer = new apigateway.CfnAuthorizer(this, 'Auth0RestJwt', {
      restApiId: restApi.restApiId,
      name: 'auth0-jwt',
      type: 'JWT',
      identitySource: 'method.request.header.Authorization',
      jwtConfiguration: {
        defaultAlgorithms: ['RS256'],
        issuers: [{ issuer, audiences: [audience] }],
      },
    });

    for (const [id, type] of [
      ['RestJwtUnauthorizedCors', apigateway.ResponseType.UNAUTHORIZED],
      ['RestJwtAccessDeniedCors', apigateway.ResponseType.ACCESS_DENIED],
    ] as const) {
      restApi.addGatewayResponse(id, {
        type,
        responseHeaders: {
          'Access-Control-Allow-Origin': `'${allowedOrigins[0]}'`,
          Vary: `'Origin'`,
        },
      });
    }

    const restIntegration = new apigateway.LambdaIntegration(handler);
    const restJwtMethods: Array<{ method: string; scopes: string[] }> = [];
    const useRestJwt = (method: apigateway.Method, scopes: string[] = []) => {
      const cfnMethod = method.node.defaultChild as apigateway.CfnMethod;
      cfnMethod.authorizationType = 'JWT';
      cfnMethod.authorizerId = restAuthorizer.attrAuthorizerId;
      if (scopes.length > 0) cfnMethod.authorizationScopes = scopes;
      restJwtMethods.push({ method: `${method.httpMethod} ${method.resource.path}`, scopes: [...scopes] });
    };

    const restPublic = restApi.root.addResource('public');
    restPublic.addCorsPreflight(restCors);
    restPublic.addMethod('GET', restIntegration);

    const restAuth = restApi.root.addResource('auth');
    const restContext = restAuth.addResource('context');
    restContext.addCorsPreflight(restCors);
    const restContextMethod = restContext.addMethod('GET', restIntegration);
    useRestJwt(restContextMethod);

    const restItems = restApi.root.addResource('items');
    restItems.addCorsPreflight(restCors);
    const restReadMethod = restItems.addMethod('GET', restIntegration);
    useRestJwt(restReadMethod, ['read:items']);
    const restWriteMethod = restItems.addMethod('POST', restIntegration);
    useRestJwt(restWriteMethod, ['write:items']);

    restApi.latestDeployment?.addToLogicalId({
      restJwtAuthorizer: {
        issuer,
        audience,
        algorithm: 'RS256',
        identitySource: 'method.request.header.Authorization',
      },
      restJwtMethods,
    });

    new CfnOutput(this, 'ApiUrl', { value: httpApi.apiEndpoint });
    new CfnOutput(this, 'HttpApiUrl', { value: httpApi.apiEndpoint });
    new CfnOutput(this, 'RestApiUrl', { value: restApi.url });
    new CfnOutput(this, 'Auth0Issuer', { value: issuer });
    new CfnOutput(this, 'Auth0Audience', { value: audience });
  }
}
