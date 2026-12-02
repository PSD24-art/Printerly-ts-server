# Printerly — Backend

**Backend API for Printerly | Online Printing Platform**

Printerly is an online printing platform designed to connect customers with local printing shops. It simplifies document submission and order management by providing a digital workflow for customers and shopkeepers.

This repository contains the backend application responsible for authentication, user registration, shop discovery, order management, document handling, and communication with external storage services.

## Live Application

- **Website:** https://printerly.in
- **Frontend Repository:** https://github.com/PSD24-art/Printerly-ts-client
- **Backend Repository:** https://github.com/PSD24-art/Printerly-ts-server

---

## 1. Problem Statement

Traditional printing services often rely on manual coordination between customers and shopkeepers, creating challenges for both sides.

- **Peak-Hour Management:** Shopkeepers struggle to manage multiple customer requests during busy hours.
- **Manual Configuration Errors:** Collecting printing preferences manually can result in incorrect prints and wasted resources.
- **Document Management:** Handling multiple customer documents and orders can become confusing.
- **Customer Waiting Time:** Customers often need to visit shops and wait in queues to submit printing requests.
- **Order Visibility:** Customers need a convenient way to check the progress of their print orders.
- **Communication Gaps:** Manual coordination can cause misunderstandings about document and printing requirements.

Printerly aims to digitize this workflow through an online platform connecting customers with local printing shops.

## 2. Backend Responsibilities

The backend provides the core application functionality:

- Customer and shopkeeper registration.
- User authentication and authorization.
- Shop discovery and retrieval.
- Printing order creation and retrieval.
- Shopkeeper dashboard functionality.
- Order status management.
- PDF document handling.
- Document storage using Amazon S3.
- Real-time communication infrastructure.

## 3. Technology Stack

| Technology           | Purpose                                |
| -------------------- | -------------------------------------- |
| Node.js              | JavaScript runtime                     |
| Express.js           | Backend framework                      |
| TypeScript           | Static typing                          |
| MongoDB              | Database                               |
| Mongoose             | MongoDB object modeling                |
| JSON Web Token (JWT) | Authentication                         |
| Cookies              | Token storage                          |
| Amazon S3            | Document storage                       |
| Multer               | File upload middleware                 |
| Socket.IO            | Real-time communication infrastructure |
| Postman              | API testing                            |
| Git & GitHub         | Version control                        |

## 4. Backend Architecture

The backend follows a modular architecture that separates application responsibilities into controllers, routes, models, middleware, services, configuration, and utility functions.

### Architecture Overview

```mermaid
flowchart TD
    A[Client - React + TypeScript] --> B[Express API]
    B --> C[Routes]
    C --> D[Authentication Middleware]
    D --> E[Role Authorization]
    E --> F[Controllers]
    F --> G[MongoDB Models]
    F --> H[S3 Services]
    H --> I[Amazon S3]
    F --> J[Utility Functions]
```

### Architectural Responsibilities

- **Routes:** Define API endpoints and connect requests to controllers.
- **Controllers:** Handle application operations such as registration, authentication, order creation, and order status updates.
- **Models:** Define database schemas and data structures.
- **Middleware:** Handle authentication, role authorization, and file upload processing.
- **Services:** Encapsulate external service integrations such as Amazon S3.
- **Utilities:** Provide reusable functionality such as JWT creation, PDF page counting, and price calculation.

## 5. Project Structure

```text
src/
│
├── index.ts
│
├── config/
│   └── s3.ts
│
├── controller/
│   ├── auth/
│   │   └── auth.ts
│   │
│   ├── customer/
│   │   ├── createOrder.ts
│   │   ├── getAllOrders.ts
│   │   └── getShops.ts
│   │
│   ├── registration/
│   │   ├── registerCustomer.ts
│   │   └── registerShop.ts
│   │
│   └── shopkeeper/
│       ├── shopkeeperDashboard.ts
│       └── updateOrderStatus.ts
│
├── middleware/
│   ├── authMiddleware.ts
│   ├── authorizeRoles.ts
│   ├── multer.ts
│   └── socket.auth.middleware.ts
│
├── model/
│   ├── File.ts
│   ├── Order.ts
│   ├── Shop.ts
│   └── User.ts
│
├── routes/
│   ├── auth.ts
│   ├── customerRouter.ts
│   ├── mainRouter.ts
│   ├── RegisterRouter.ts
│   └── shopkeeperRouter.ts
│
├── services/
│   └── s3.services.ts
│
├── types/
│   ├── express.d.ts
│   └── interfaces.ts
│
└── utils/
    ├── asyncHandler.ts
    ├── calculateTotalPrice.ts
    ├── countPdfPages.ts
    ├── createJwt.ts
    ├── getOtp.ts
    └── globalErrorHandler.ts
```

## 6. Authentication and Authorization

Printerly uses JWT-based authentication with cookie storage.

### Authentication Details

- JWT is used for authentication.
- The authentication token is stored in an HTTP-only cookie.
- JWT expiration is configured for 7 days.
- Authentication middleware validates incoming authenticated requests.
- Role-based authorization separates customer and shopkeeper access.

### User Roles

| Role       | Responsibility                                   |
| ---------- | ------------------------------------------------ |
| Customer   | Discover shops and place printing orders         |
| Shopkeeper | Manage incoming orders and update order statuses |

### Authentication Flow

```mermaid
flowchart TD
    A[User Login] --> B[Authentication Controller]
    B --> C[Validate Credentials]
    C --> D[Generate JWT]
    D --> E[Set Authentication Cookie]
    E --> F[Authenticated Requests]
    F --> G[Authentication Middleware]
    G --> H[Role Authorization]
    H --> I[Protected Controller]
```

## 7. Database Models

The application contains four primary database models:

| Model | Responsibility                |
| ----- | ----------------------------- |
| User  | User-related information      |
| Shop  | Printing shop information     |
| Order | Printing order information    |
| File  | Uploaded document information |

These models represent the main entities involved in the printing workflow.

## 8. Core Backend Modules

### Authentication

- User authentication.
- JWT generation.
- Cookie-based token storage.
- Authentication middleware.

### Registration

- Customer registration.
- Shopkeeper registration.

### Customer Operations

- Retrieve available printing shops.
- Create printing orders.
- Retrieve customer orders.

### Shopkeeper Operations

- Access shopkeeper dashboard.
- Retrieve and manage shop-related orders.
- Update order statuses.

### Document Management

- Handle file uploads through middleware.
- Integrate with Amazon S3 for document storage.
- Maintain document-related data through the File model.

## 9. Real-Time Order Updates

Printerly uses **Socket.IO** to provide real-time order updates between customers and shopkeepers.

When a customer places a new printing order, the shopkeeper's dashboard receives the update automatically without requiring a page refresh.

### How It Works

1. A customer submits a printing order.
2. The backend processes and saves the order.
3. The backend emits a real-time event through Socket.IO.
4. The shopkeeper's connected dashboard listens for the event.
5. The newly created order appears automatically.

### Real-Time Workflow

```mermaid
sequenceDiagram
    participant C as Customer
    participant API as Express Backend
    participant DB as MongoDB
    participant S as Socket.IO
    participant D as Shopkeeper Dashboard

    C->>API: Submit printing order
    API->>DB: Save order
    DB-->>API: Order created
    API->>S: Emit new order event
    S-->>D: Notify connected shopkeeper
    D->>D: Update dashboard without refresh
```

### Benefits

- Instant visibility of incoming orders.
- Eliminates manual dashboard refreshing.
- Helps shopkeepers manage incoming requests during peak hours.
- Improves coordination between customers and printing shops.

## 10. Amazon S3 Integration

Printerly uses Amazon S3 for document storage.

The backend contains dedicated configuration and service modules:

- `config/s3.ts`
- `services/s3.services.ts`

The application separates file-storage integration from the main controller logic through a dedicated service layer.

This keeps external storage operations organized and easier to maintain.

## 11. Utility Functions

The backend includes reusable utility functions for common operations.

| Utility                  | Responsibility                |
| ------------------------ | ----------------------------- |
| `asyncHandler.ts`        | Asynchronous request handling |
| `calculateTotalPrice.ts` | Printing price calculation    |
| `countPdfPages.ts`       | PDF page counting             |
| `createJwt.ts`           | JWT generation                |
| `getOtp.ts`              | OTP generation                |
| `globalErrorHandler.ts`  | Centralized error handling    |

## 12. Environment Variables

Create a `.env` file in the backend root directory.

Configure the following values according to your implementation:

```env
PORT=
MONGODB_URI=
JWT_SECRET=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_REGION=
AWS_BUCKET_NAME=
```

Additional environment variables may be required depending on the services configured in the application.

**Security considerations:**

- Never commit `.env` files.
- Never expose AWS credentials in frontend code.
- Use environment variables for sensitive configuration.
- Use a separate configuration for production and development environments.

## 13. Getting Started

### Prerequisites

- Node.js
- npm
- MongoDB
- AWS account with an appropriately configured S3 bucket

### Clone Repository

```bash
git clone https://github.com/PSD24-art/Printerly-ts-server.git
```

### Navigate to Project

```bash
cd Printerly-ts-server
```

### Install Dependencies

```bash
npm install
```

### Configure Environment Variables

Create a `.env` file and configure the required environment variables.

### Start the Backend

Use the development or production scripts defined in `package.json`.

```bash
npm run dev
```

_Verify the actual npm scripts before publishing this command._

## 14. API Testing

Postman is used to test backend API endpoints and validate application functionality.

The main API modules include:

- Authentication
- Customer registration
- Shopkeeper registration
- Shop discovery
- Order creation
- Order retrieval
- Shopkeeper dashboard
- Order status updates

Refer to the route files for the actual endpoint definitions.

## 15. Error Handling

The backend includes reusable error-handling utilities:

- `asyncHandler.ts`
- `globalErrorHandler.ts`

These utilities support centralized handling of asynchronous controller errors and application-level errors.

## 16. Future Improvements

Potential areas for further development include:

- Online payment integration.
- Enhanced order tracking and notifications.
- Improved order management workflows.
- Additional automated backend testing.
- Improved monitoring and logging.

---

## Related Repository

**Printerly Frontend**

https://github.com/PSD24-art/Printerly-ts-client

The frontend provides the customer-facing interface and communicates with this backend through API requests.

---

**Printerly — Print smarter. Order simpler.**
