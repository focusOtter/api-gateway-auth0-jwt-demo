import { CfnOutput, Duration, RemovalPolicy, Stack, StackProps } from 'aws-cdk-lib';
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
      bundling: {
        minify: true,
        sourceMap: true,
      },
    });

    const api = new HttpApi(this, 'OtterHttpApi', {
      apiName: 'auth0-jwt-otter-demo',
      corsPreflight: {
        allowOrigins: allowedOrigins,
        allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST, CorsHttpMethod.OPTIONS],
        allowHeaders: ['authorization', 'content-type'],
        maxAge: Duration.hours(1),
      },
    });

    const authorizer = new HttpJwtAuthorizer('Auth0Jwt', issuer, {
      authorizerName: 'auth0-jwt',
      jwtAudience: [audience],
    });
    const integration = new HttpLambdaIntegration('OtterIntegration', handler);

    api.addRoutes({
      path: '/public',
      methods: [HttpMethod.GET],
      integration,
    });
    api.addRoutes({
      path: '/auth/context',
      methods: [HttpMethod.GET],
      integration,
      authorizer,
    });
    api.addRoutes({
      path: '/items',
      methods: [HttpMethod.GET],
      integration,
      authorizer,
      authorizationScopes: ['read:items'],
    });
    api.addRoutes({
      path: '/items',
      methods: [HttpMethod.POST],
      integration,
      authorizer,
      authorizationScopes: ['write:items'],
    });

    new CfnOutput(this, 'ApiUrl', { value: api.apiEndpoint });
    new CfnOutput(this, 'Auth0Issuer', { value: issuer });
    new CfnOutput(this, 'Auth0Audience', { value: audience });
  }
}
