UPNEXT

Complete Backend Development & System Integration Specification

Brand Name: UpNext
Official Tagline: Convenience Redefined.

PROJECT OVERVIEW

UpNext is a comprehensive salon queue management, customer experience and business management platform designed to connect customers, barbers, receptionists, managers and salon owners through a single integrated ecosystem.

The frontend application has already been developed with its established design, navigation, dashboards, interfaces and user workflows.

The objective is to develop and integrate a complete, secure, scalable and reliable backend that supports all existing frontend functionality and enables genuine daily business operations.

Do not unnecessarily redesign or rebuild the existing frontend.

The backend must support the existing frontend and ensure that all buttons, forms, dashboards, calculations, notifications and workflows function using persistent, real-time business data.

⸻

1. INITIAL PROJECT INSPECTION

Before beginning backend development or integration, inspect the existing project thoroughly.

Review:

* Existing frontend source code.
* Existing backend source code, if available.
* Existing components and screens.
* Current database structure.
* Existing APIs.
* Authentication system.
* Queue management workflows.
* Role-based access requirements.
* Customer application.
* Business application.
* Financial management functionality.
* Hairstyle catalogue and image assets.
* Existing navigation and user journeys.

Identify:

* Features already implemented.
* Features requiring backend integration.
* Missing database structures.
* Missing API endpoints.
* Incomplete business logic.
* Security vulnerabilities.
* Integration dependencies.
* Potential inconsistencies between frontend and backend.

Create a recoverable project checkpoint or Git branch before making significant changes.

Preserve all existing functionality wherever possible.

⸻

2. APPLICATION ARCHITECTURE

UpNext consists of TWO separate applications supported by a shared backend and database infrastructure.

APPLICATION 1: UpNext Customer App

Exclusively designed for customers.

Functions include:

* Guest access.
* Customer registration.
* Customer login.
* Password recovery.
* Salon discovery.
* Salon search and filtering.
* Nearby salon listings.
* Salon profiles.
* Branch selection.
* Barber selection.
* Services and starting prices.
* Live queue information.
* Remote queue joining.
* Public queue tokens.
* Private arrival verification codes.
* Arrival countdown.
* Live queue tracking.
* Appointment requests.
* Hairstyle catalogue.
* Favourite hairstyles.
* Hairstyle reference selection.
* AI Hairstyle Studio.
* Google Maps directions.
* Salon contact information.
* Customer notifications.
* Customer visit history.
* Customer ratings and reviews.
* Customer profile management.

APPLICATION 2: UpNext Business App

Designed for:

* Salon owners.
* Branch managers.
* Receptionists.
* Barbers.

Each role must have an appropriate dashboard, functionality and permission structure.

The Customer App and Business App must communicate through the same underlying backend.

Actions performed in one application must update the relevant information in the other application.

For example:

Customer joins queue → Barber receives queue entry → Barber verifies arrival → Customer receives arrival confirmation → Barber starts service → Customer sees updated status → Barber completes service → Owner’s financial records update → Customer’s visit history updates.

⸻

3. USER AUTHENTICATION AND ACCOUNT MANAGEMENT

Implement secure authentication for all registered users.

User types:

1. Customer.
2. Salon owner.
3. Manager.
4. Receptionist.
5. Barber.
6. UpNext platform administrator.

3.1 Registration

Support appropriate registration processes for each user type.

Customer registration may include:

* Full name.
* Mobile number.
* Email address, where applicable.
* UpNext password.
* Profile photograph, optional.
* Verified contact information.

Business registration must include:

* Owner name.
* Contact number.
* Email address, where applicable.
* UpNext password.
* Business details.

Staff accounts should be created or invited by authorised business owners or managers.

3.2 Login

Support:

* Secure login.
* Logout.
* Session management.
* Remembered login where appropriate.
* Account verification.
* Login attempt protection.
* Password visibility controls on the frontend.

Users must create their own UpNext passwords.

Never request existing Gmail, Apple or other third-party account passwords.

3.3 Password Recovery

Implement:

* Forgot Password functionality.
* Verified email or mobile-based recovery.
* Expiring reset tokens.
* Secure password changes.
* Protection against unauthorised password resets.

3.4 Guest Customers

Customers must be able to browse salons and join queues without mandatory account registration.

Guest queue entries must have secure session credentials so that guests can:

* Access their own active queue.
* View their private arrival verification code.
* Track their queue status.
* Receive supported notifications.
* Cancel their own queue request where permitted.

Provide an option for guests to register an account.

Where appropriate, securely associate verified previous guest visits with the newly registered account.

Do not use public queue tokens or arrival verification codes as the sole credentials for accessing private customer information.

⸻

4. ROLE-BASED ACCESS CONTROL

Implement backend-enforced role-based access control.

Do not rely solely on hiding frontend buttons.

4.1 Salon Owner

The owner should have authorised access to:

* Main business dashboard.
* All owned branches.
* Branch creation and management.
* Staff management.
* Barber management.
* Service management.
* Starting-price management.
* Queue management.
* Appointment management.
* Financial records.
* Sales.
* Expenses.
* Assets and liabilities.
* Profit reports.
* Commission records.
* Customer analytics.
* Barber performance.
* Business reports.
* AI Business Assistant.
* Business settings.
* Staff permissions.

4.2 Branch Manager

Managers should have access to their assigned branches only, subject to owner-configured permissions.

Functions may include:

* Branch operations.
* Queue management.
* Staff availability.
* Walk-in registration.
* Arrival verification.
* Barber assignment.
* Appointment management.
* Customer assistance.
* Branch performance.
* Authorised financial information.

4.3 Receptionist

Receptionists should have access to:

* Assigned branch queue.
* Walk-in registration.
* Remote customer arrival verification.
* Barber assignment and reassignment.
* Appointment management.
* Customer assistance.
* Authorised payment recording.

Receptionists must not automatically receive access to confidential owner financial records.

4.4 Barber

Barbers should have access to:

* Personal dashboard.
* Assigned branch.
* Own customer queue.
* Remote customers.
* Walk-in customers.
* Customer hairstyle references.
* Special instructions.
* Arrival verification where authorised.
* Start service.
* Agreed final-price entry.
* Complete service.
* Payment recording where authorised.
* Availability management.
* Personal performance.

Barbers must not automatically access:

* Other barbers’ confidential records.
* Owner profit information.
* Business expenses.
* Commission settlement information.
* Other branches’ private data.

4.5 Platform Administrator

Develop a secure administration system for authorised UpNext administrators.

Functions should include:

* Business registration management.
* Salon approval.
* Branch approval where required.
* User management.
* Account suspension.
* Business activation and deactivation.
* Platform-wide commission reporting.
* Commission settlement management.
* Customer complaint management.
* Review moderation.
* Hairstyle catalogue management.
* Platform analytics.
* System configuration.
* Audit logs.

Administrative access must be strictly controlled.

⸻

5. SALON REGISTRATION AND BUSINESS ONBOARDING

Create a complete guided salon registration process.

Step 1: Owner Account

Collect:

* Owner name.
* Contact number.
* Email address, where applicable.
* Password.
* Required verification details.

Step 2: Business Information

Collect:

* Salon business name.
* Business description.
* Business logo.
* Business contact information.
* Registration information, where required.

Step 3: Branch Information

Collect:

* Branch name.
* Branch address.
* Contact number.
* Geographic coordinates.
* Google Maps location.
* Opening hours.
* Closing hours.
* Operating days.
* Salon photographs.
* Branch status.

Step 4: Services

Allow owners to configure:

* Service name.
* Starting price in LKR.
* Service description.
* Optional expected service duration for internal operational use.
* Active or inactive status.
* Branch assignment.

Step 5: Staff

Allow owners to:

* Add barbers.
* Add managers.
* Add receptionists.
* Create or invite staff accounts.
* Assign roles.
* Configure permissions.
* Assign staff to branches.
* Manage staff availability.

Step 6: Business Activation

Support business statuses such as:

* Registration incomplete.
* Pending approval.
* Approved.
* Active.
* Suspended.
* Inactive.

Only eligible, active and approved salon branches should appear in public customer discovery.

⸻

6. MULTIPLE BRANCH MANAGEMENT

A single salon business may operate multiple branches.

Example:

Business: Royal Salon

* Akurana Branch.
* Kandy Branch.
* Peradeniya Branch.
* Colombo Branch.

The owner must manage all branches through one business account.

Each branch must have its own independent:

* Queue.
* Barbers.
* Managers.
* Receptionists.
* Services.
* Starting prices.
* Operating hours.
* Contact information.
* Location.
* Salon photographs.
* Appointments.
* Arrival policies.
* Sales records.
* Expenses.
* Assets and liabilities.
* Customer activity.
* Financial records.
* Commission records.

6.1 Branch Selector

Support:

* All branches.
* Individual branch selection.

Dashboard results must update according to the selected branch.

6.2 Consolidated Business Reporting

Owners should be able to view:

* Total customers across all branches.
* Total revenue.
* Total expenses.
* Total profit.
* Total completed sessions.
* Total active barbers.
* Total commissions.
* Branch-wise sales.
* Branch-wise expenses.
* Branch-wise performance.
* Branch-wise customer activity.

6.3 Staff Transfers

Allow authorised owners to transfer staff between branches.

Preserve historical records under the branch where the original transaction occurred.

Do not move historical sales, completed services or performance records when transferring a barber.

Prevent transfers that create conflicting active service assignments.

6.4 Branch Data Isolation

Queues must never be mixed between branches.

Every queue entry, appointment, completed service, sale, expense and commission record must be associated with the correct business and branch.

⸻

7. CUSTOMER SALON DISCOVERY

Develop backend services for discovering registered salon branches.

Customers should be able to:

* Browse nearby salons.
* Search by salon name.
* Search by location.
* View popular salons.
* Filter by available services.
* Filter by open or closed status.
* Filter by ratings.
* Compare starting prices.
* Compare current queue information.
* View available barbers.

Each active branch should appear as an independent customer-facing listing while remaining associated with its parent business.

Support location-based search using customer-provided or permission-based geographic location.

7.1 Salon Profile

Provide:

* Salon name.
* Branch name.
* Address.
* Contact number.
* Salon description.
* Photographs.
* Geographic location.
* Google Maps directions.
* Opening hours.
* Open or closed status.
* Ratings.
* Reviews.
* Available services.
* Starting prices.
* Available barbers.
* Current queue information.
* Appointment availability, if enabled.

Do not expose customer names, private codes or confidential salon data through public salon listings.

⸻

8. SERVICE MANAGEMENT

Owners must be able to create, edit, enable and disable services independently for each branch.

Default service examples:

* Haircut.
* Beard trimming.
* Haircut and beard.
* Facial.
* Cleanup.
* Hair treatment.
* Head massage.
* Children’s haircut.
* Baby haircut.
* Hair colouring.
* Other services.

Allow businesses to create custom services.

Each service should support:

* Unique service ID.
* Business ID.
* Branch ID.
* Service name.
* Description.
* Starting price.
* Active status.
* Creation date.
* Last updated date.

Do not restrict businesses to predefined service categories.

⸻

9. STARTING PRICE AND FINAL PRICE MANAGEMENT

All customer-facing service prices must be starting prices rather than guaranteed final prices.

Examples:

* Haircut — Starts from LKR 800.
* Beard trimming — Starts from LKR 500.
* Facial — Starts from LKR 2,000.
* Cleanup — Starts from LKR 1,000.

Display the following disclaimer in the appropriate customer-facing service menu:

“Prices shown are starting prices, not fixed prices. The final price may vary depending on your selected style and service requirements. Your barber will confirm the final price before starting the service.”

Starting prices should not be unnecessarily repeated on queue confirmation screens or active queue screens.

9.1 Separate Price Records

Maintain separate values for:

* Advertised starting price at the time of booking.
* Agreed final price.
* Actual amount collected.
* Outstanding customer amount, where applicable.

Do not automatically assume that all these amounts are equal.

Preserve historical starting-price records even when owners subsequently update service prices.

9.2 Final Price Confirmation

Before commencing the actual service:

1. Barber opens the customer entry.
2. Barber discusses the final price with the customer.
3. Barber enters the agreed price.
4. Barber confirms that the customer has agreed.
5. Barber starts the service.
6. Service proceeds.

If the agreed price changes during the service:

* Require the barber to confirm that the revised price was communicated and accepted.
* Record the previous price.
* Record the revised price.
* Record the time and authorised user making the change.

9.3 Service Completion

When completing the service, record:

* Agreed final price.
* Actual amount collected.
* Payment method, where applicable.
* Payment status.
* Outstanding amount, where applicable.
* Optional notes.

Support appropriate payment statuses:

* Paid.
* Partially paid.
* Unpaid.

Maintain separate records for recorded sales and actual cash collections.

⸻

10. REMOTE QUEUE MANAGEMENT

Remote customers should be able to join a salon queue from their mobile devices.

The customer should:

1. Select a salon branch.
2. Select a service or supported combination of services.
3. Select a preferred barber or Any Available Barber.
4. Enter their name or use their customer profile.
5. Select an optional hairstyle reference.
6. Add optional special instructions.
7. Confirm the queue request.
8. Receive a public queue token.
9. Receive a private arrival verification code.
10. Receive an arrival deadline.

Every remote queue entry must initially have the status:

NOT ARRIVED

Remote customers must not be treated as physically present until their arrival has been verified.

Preserve the existing queue workflow, including the handling of verified arrivals and physically present customers.

Prevent customers who have not arrived from blocking a barber’s current service or physically present customers.

⸻

11. WALK-IN CUSTOMER MANAGEMENT

Authorised salon staff must be able to add walk-in customers.

Support:

* Named customers.
* Anonymous customers.
* Optional registered customer association.
* Service selection.
* Barber selection.
* Any Available Barber assignment.
* Optional hairstyle reference.
* Optional special instructions.
* Public queue token generation.

Walk-in customers should be marked physically arrived immediately.

A separate arrival verification process is not required for walk-ins registered by authorised staff.

Walk-in customers must be included in:

* Queue statistics.
* Daily customer counts.
* Completed service records.
* Revenue records.
* Barber performance.
* Commission calculations.

⸻

12. PUBLIC QUEUE TOKEN

Every queue entry must receive a public queue token.

Examples:

* UN016
* UN017
* UN018
* UN019
* UN024

Preserve the sequential UN token format.

The public queue token must be visible in:

* Customer queue confirmation.
* Customer active queue.
* Barber dashboard.
* Receptionist dashboard.
* Manager dashboard.
* Owner queue management.
* Completed service records.

The system must maintain an immutable internal queue ID separately from the public token.

Implement database-level protections against duplicate active tokens within the applicable branch and token sequence.

The public token is for queue identification.

It must never serve as an authentication credential or arrival verification credential.

⸻

13. SECRET SIX-DIGIT ARRIVAL VERIFICATION CODE

Every remote queue entry must receive a separate private six-digit numeric code.

Examples:

* 482917
* 730461
* 195824

The code must:

* Contain exactly six digits.
* Contain no letters.
* Be generated using cryptographically secure randomness.
* Be unique among active codes within the relevant branch.
* Be linked to the correct queue entry.
* Be visible only to the authorised customer through their private queue access.
* Expire when the arrival deadline expires.
* Become invalid after successful verification.
* Become invalid after cancellation.

Preserve leading zeros where applicable.

13.1 Arrival Verification Workflow

When a remote customer physically arrives:

1. Customer provides the six-digit code.
2. Authorised barber or receptionist opens the arrival verification interface.
3. Staff enters the code.
4. Backend validates the code against an eligible active queue entry in the correct branch.
5. Backend checks the arrival deadline.
6. Backend verifies that the code has not previously been used.
7. Customer status changes to ARRIVED.
8. Actual arrival time is recorded.
9. Verification code is invalidated.
10. Customer receives updated queue status.

Knowing a customer’s public UN token must not allow staff to bypass normal arrival verification.

13.2 Security Requirements

Implement:

* Verification attempt limits.
* Rate limiting.
* Branch-level verification.
* Expiration checks.
* Replay prevention.
* Secure code storage.
* Verification audit records.

Do not expose secret verification codes in:

* Public queue displays.
* Other customers’ screens.
* General staff queue lists.
* Public API responses.
* Application logs.
* Analytics systems.

⸻

14. ARRIVAL COUNTDOWN

The default arrival deadline is 20 minutes after joining a remote queue.

Backend requirements:

* Record the exact joining timestamp.
* Calculate the arrival deadline.
* Store the authoritative server-side deadline.
* Return the deadline to the customer application.
* Maintain accuracy after application refresh or reopening.
* Validate deadlines server-side.

The customer should prominently see:

TIME LEFT TO ARRIVE

19:42

“Please reach the salon before the timer reaches zero.”

The arrival countdown must stop once the customer’s arrival is verified.

14.1 Expired Arrivals

When the arrival deadline expires:

* Mark the queue entry as expired or late according to the configured policy.
* Invalidate the original verification code.
* Update the queue.
* Notify the customer.
* Preserve the historical record.

Do not silently delete expired queue records.

Allow authorised owners to configure supported arrival deadlines and late-arrival policies.

The default must remain 20 minutes.

14.2 Waiting Time

Do not prominently display estimated waiting times.

Customer queue position and the number of customers ahead should be the primary waiting information.

The 20-minute arrival requirement applies regardless of the number of customers ahead.

⸻

15. QUEUE MANAGEMENT ENGINE

Develop a reliable queue management system supporting independent branch queues and barber-specific queues.

Support:

* Preferred barber selection.
* Any Available Barber selection.
* Remote customers.
* Walk-in customers.
* Arrival verification.
* Customer reassignment.
* Queue cancellation.
* Customer absence.
* Queue expiration.
* Barber availability.
* Service commencement.
* Service completion.

15.1 Queue Statuses

Support appropriate status transitions, including:

* Not Arrived.
* Arrived.
* Waiting.
* In Service.
* Completed.
* Cancelled.
* Absent / No-show.
* Expired.

Define permitted transitions and prevent invalid transitions.

For example:

* A completed service cannot be started again.
* An expired verification code cannot confirm arrival.
* A cancelled queue cannot generate a completed service charge.
* A barber cannot accidentally complete the same service twice.

15.2 Queue Assignment

When a customer selects Any Available Barber:

* Consider eligible barbers.
* Consider barber availability.
* Consider active service assignments.
* Consider current queue workloads.
* Consider service capabilities where configured.
* Assign the customer according to the configured queue assignment policy.

Allow authorised staff to reassign customers where necessary.

15.3 Real-Time Synchronisation

Queue changes should be reflected promptly across:

* Customer App.
* Barber dashboard.
* Receptionist dashboard.
* Manager dashboard.
* Owner dashboard.
* Applicable salon queue displays.

Use an appropriate real-time communication mechanism supported by the existing architecture.

Handle:

* Concurrent updates.
* Duplicate requests.
* Network interruptions.
* Reconnection.
* Stale data.
* Simultaneous staff actions.

⸻

16. BARBER AVAILABILITY MANAGEMENT

Support barber statuses such as:

* Available.
* Serving Customer.
* On Break.
* Unavailable.
* Offline.

Barbers and authorised staff should be able to update availability.

Prevent unavailable or offline barbers from receiving inappropriate automatic customer assignments.

Owners should be able to:

* Configure staff availability.
* View active barbers.
* Manage branch assignments.
* Monitor active services.
* Review staff activity.

Preserve existing customer assignments when a barber takes a break unless authorised reassignment occurs.

⸻

17. APPOINTMENT MANAGEMENT

Support an optional appointment functionality independent of immediate remote queue joining.

Allow customers to:

* Select a branch.
* Select a service.
* Select a preferred barber where supported.
* Select an available date and time.
* Submit an appointment request.

Appointment statuses should include:

* Requested.
* Accepted.
* Rejected.
* Cancelled.
* Completed.
* No-show.

Appointments should require barber or authorised salon acknowledgement according to the existing business workflow.

Do not present an unaccepted appointment request as a confirmed booking.

Prevent conflicting appointment assignments.

When an accepted appointment customer arrives, allow authorised staff to integrate the appointment into the relevant operational queue.

⸻

18. QR CODE FUNCTIONALITY

Provide branch-specific QR codes for physical salon locations.

QR codes should allow customers to:

* Open the correct salon branch profile.
* Browse services.
* Browse hairstyles.
* Access applicable queue joining functionality.

Support printable QR codes for placement:

* Outside the salon.
* Inside the salon.
* At the reception desk.

QR codes must not bypass authentication, arrival verification or other security requirements.

Scanning a publicly accessible QR code alone must not be considered proof of physical arrival.

⸻

19. HAIRSTYLE REFERENCE CATALOGUE

Use the existing hairstyle files supplied separately.

Preserve the exact hairstyle names, categories and classification provided in those files.

Do not invent replacement categories or substitute unrelated images.

19.1 Asset Inspection

Inspect all hairstyle assets and identify:

* Existing categories.
* Existing hairstyle names.
* Unique hairstyle entries.
* Primary photographs.
* Front views.
* Side views.
* Back views.
* Duplicate assets.
* Missing assets.
* Baby hairstyles.
* Children’s hairstyles.
* Beard styles.

Import all supplied categories.

Verify appropriate usage rights for any photographs distributed through the platform.

Do not represent generated reference illustrations as genuine haircut photographs.

19.2 Hairstyle Data Structure

Each hairstyle should have:

* Unique hairstyle ID.
* Hairstyle name.
* Category ID.
* Category name.
* Description, where available.
* Optional styling instructions.
* Primary image.
* Available front-view image.
* Available side-view image.
* Available back-view image.
* Active status.
* Image source or rights information where applicable.

Multiple image angles must belong to one hairstyle entry.

Do not create separate hairstyle entries for each image angle.

19.3 Image Management

Support:

* Secure image storage.
* Optimised thumbnails.
* High-resolution detail images.
* Appropriate image compression.
* Responsive image delivery.
* Image caching.
* Missing-image handling.

Do not stretch, distort or unnecessarily crop supplied photographs.

Where an angle is missing, clearly identify it rather than substituting an unrelated photograph.

19.4 Customer Catalogue Functions

Customers should be able to:

* Browse hairstyles.
* Search hairstyles.
* Filter by category.
* Open hairstyle details.
* View available image angles.
* Save favourites.
* Remove favourites.
* Select a preferred hairstyle.
* Attach a hairstyle to a queue request.

Persist favourites for registered customers.

Support local or securely session-associated favourites for guests where practical.

⸻

20. CUSTOMER-TO-BARBER HAIRSTYLE CONNECTION

When a customer selects a hairstyle and joins a queue, the selected hairstyle must become associated with that specific queue entry.

Example:

Customer: Ahmed
Queue Token: UN024
Service: Haircut
Selected Hairstyle: Mid Taper Fade

The barber must be able to access:

* Hairstyle name.
* Primary image.
* Front view.
* Side view.
* Back view.
* Description.
* Optional styling instructions.
* Customer special instructions.

Allow customers to update their selected hairstyle before service commencement.

When the hairstyle changes:

* Update the queue entry.
* Notify the assigned barber.
* Preserve appropriate change history.

Once the service has started, hairstyle changes should be handled through an authorised service update.

Preserve the selected hairstyle throughout the complete customer journey:

Queue request → Arrival → Waiting → Currently in Service → Service Completion → Visit History.

Historical hairstyle references should remain accessible even if catalogue content is subsequently changed or disabled, subject to asset rights and retention policies.

⸻

21. AI HAIRSTYLE STUDIO

Implement the backend structure for an optional AI-powered hairstyle visualisation feature.

Customers should be able to:

* Upload their own photograph.
* Select a hairstyle.
* Select a beard style.
* Request a hairstyle preview.
* Compare generated results.
* Save preferred results.
* Attach a selected preview to a queue request.

If an actual image generation or transformation provider is integrated:

* Store API credentials securely on the backend.
* Validate uploaded photographs.
* Implement upload limits.
* Implement request rate limits.
* Manage generation jobs.
* Track generation statuses.
* Handle failed requests.
* Control generation costs.
* Obtain appropriate customer consent.
* Provide image deletion functionality.
* Apply suitable privacy and retention policies.

Clearly distinguish AI-generated hairstyle previews from the original reference catalogue.

Generated previews must not be presented as guaranteed haircut outcomes.

If an AI provider has not yet been configured, keep the feature unavailable or appropriately marked until genuine integration is completed.

The core hairstyle catalogue and queue management system must operate independently of AI services.

⸻

22. BARBER PERSONAL DASHBOARD

Provide real-time operational data for each barber.

Display:

* Barber name.
* Assigned branch.
* Availability status.
* Current customer.
* Next customers.
* Total assigned queue.
* Remote customers.
* Walk-in customers.
* Customers served today.
* Personal performance information.

Each queue entry should include:

* Customer name or anonymous identifier.
* Public queue token.
* Requested service.
* Joining time.
* Arrival status.
* Customer type.
* Selected hairstyle.
* Special instructions.

Support actions:

* Add Walk-In.
* Verify Arrival.
* View Hairstyle Reference.
* Start Service.
* Complete Service.
* Cancel Service.
* Mark Customer Absent.
* Take Break.
* Resume Availability.

All actions must update persistent records and relevant connected dashboards.

⸻

23. CURRENTLY IN SERVICE / OPEN CHAIR

When a barber selects START SERVICE, open the dedicated current service workflow.

Display:

* Customer name.
* Public queue token.
* Customer photograph, if voluntarily supplied.
* Requested service.
* Selected hairstyle.
* Large hairstyle reference photographs.
* Available front, side and back views.
* Optional AI preview selected by the customer.
* Customer special instructions.
* Service start time.
* Agreed final price.
* Service duration.

Require arrival confirmation or valid walk-in status before starting a service.

Require confirmation of the agreed final price before the actual service begins.

The backend must retain the service state even if:

* The application closes.
* The device disconnects.
* The barber logs out.
* The page refreshes.

Support:

* Update Agreed Price.
* Complete Service.
* Cancel Service.

Prevent a barber from accidentally opening multiple simultaneous active services unless a specifically supported business workflow permits it.

⸻

24. SERVICE COMPLETION

When a barber completes a service, require:

* Customer reference.
* Queue reference.
* Completed service details.
* Agreed final price.
* Actual amount collected.
* Payment method, where applicable.
* Payment status.
* Optional notes.

Upon successful completion:

1. Mark the service as completed.
2. Record the completion timestamp.
3. Calculate service duration.
4. Update the queue.
5. Update barber availability.
6. Update barber performance.
7. Create the appropriate sales record.
8. Record payment information.
9. Record the applicable UpNext commission.
10. Update owner dashboards.
11. Update branch analytics.
12. Update customer visit history.
13. Enable the customer to leave a review.
14. Trigger relevant notifications.

Use reliable database transactions and idempotency protections to prevent partial or duplicate financial records.

⸻

25. SALES AND REVENUE MANAGEMENT

Support sales generated through:

* Remote queue customers.
* Walk-in customers.
* Appointments.
* Authorised manual sales entries.

Each sales record should include:

* Unique transaction ID.
* Business ID.
* Branch ID.
* Queue or service reference, where applicable.
* Customer reference, where applicable.
* Barber reference.
* Service details.
* Agreed final amount.
* Amount collected.
* Outstanding amount.
* Payment method.
* Transaction date.
* Created by.
* Adjustment or reversal references, where applicable.

Support:

* Daily sales.
* Weekly sales.
* Monthly sales.
* Annual sales.
* Branch-wise sales.
* Barber-wise sales.
* Service-wise sales.
* Remote customer sales.
* Walk-in customer sales.

Distinguish between recorded revenue and actual collections.

Do not allow ordinary users to silently delete historical completed sales.

Support authorised corrections through auditable adjustments or reversals.

Manual sales must not generate duplicate revenue or commission for an already recorded service session.

⸻

26. EXPENSE MANAGEMENT

Provide a complete expense management system.

Expenses should be visible on the main owner dashboard.

Display:

* Today’s expenses.
* This week’s expenses.
* This month’s expenses.
* Branch-wise expenses.
* Expense category summaries.

Provide a convenient Add Expense function.

26.1 Default Expense Categories

Include:

1. Rent.
2. Food and Meals.
3. Staff Salaries.
4. Barber Wages.
5. Electricity.
6. Water.
7. Internet and Telephone.
8. Transportation.
9. Fuel.
10. Cleaning Supplies.
11. Hair Products and Consumables.
12. Equipment Maintenance.
13. Repairs.
14. Marketing.
15. UpNext Commission.
16. Other Expenses.

Food and Meals must be an easily accessible category.

26.2 Custom Expense Categories

Allow owners to:

* Create custom categories.
* Edit category names.
* Activate or deactivate categories.

Example:

Staff Accommodation.

Do not remove historical expense associations when a category is renamed or deactivated.

26.3 Expense Records

Each expense should include:

* Expense ID.
* Business ID.
* Branch ID.
* Expense name.
* Category.
* Amount in LKR.
* Expense date.
* Optional description.
* Optional receipt attachment.
* Payment method or status, where applicable.
* Created by.
* Creation timestamp.

Support authorised expense corrections and audit history.

26.4 Expense Analytics

Provide:

* Daily expense reports.
* Weekly expense reports.
* Monthly expense reports.
* Annual expense reports.
* Expenses by category.
* Expenses by branch.
* Sales versus expenses.
* Expense trends.

Prevent UpNext commission from being counted twice.

⸻

27. ASSET AND LIABILITY MANAGEMENT

Support the existing business management functionality for tracking assets and liabilities.

Assets

Examples:

* Barber chairs.
* Mirrors.
* Haircut equipment.
* Computers.
* Salon furniture.
* Cash balances.
* Customer receivables.
* Other assets.

Allow owners to record:

* Asset name.
* Asset category.
* Branch.
* Purchase date.
* Purchase amount.
* Optional current carrying value.
* Optional description.
* Active or disposed status.

Liabilities

Examples:

* Supplier balances.
* Equipment financing.
* Outstanding wages.
* Outstanding rent.
* UpNext commission payable.
* Other liabilities.

Support:

* Liability creation.
* Outstanding balance tracking.
* Payment records.
* Settlement status.

Distinguish asset purchases, financing transactions and liability settlements from ordinary operating expenses.

Do not describe basic management records as fully compliant statutory financial statements unless the necessary accounting functionality has been implemented.

⸻

28. PROFIT AND FINANCIAL ANALYTICS

Develop financial analytics based on actual transaction records.

Provide:

* Daily revenue.
* Weekly revenue.
* Monthly revenue.
* Annual revenue.
* Operating expenses.
* UpNext commission expense.
* Estimated operating profit.
* Profit margin.
* Cash collections.
* Outstanding customer amounts.
* Branch-wise profitability.
* Historical financial comparisons.

Management operating profit calculation:

Recorded revenue
Less: Operating expenses excluding separately recorded UpNext commission
Less: UpNext commission expense
Equals: Estimated operating profit

Prevent double counting of commission.

Commission settlement should reduce the outstanding commission liability rather than create a second commission expense.

Clearly distinguish profitability from cash flow.

Support appropriate filters:

* Today.
* Yesterday.
* This week.
* This month.
* Last month.
* Custom date range.
* Individual branch.
* All branches.
* Barber.
* Service.

⸻

29. UPNEXT COMMISSION MANAGEMENT

Preserve the existing commission business model.

Commission: LKR 30 per completed chargeable service session.

Commission applies to:

* Remote customers.
* Walk-in customers.
* Appointment customers receiving completed services.
* All applicable service types.

Do not charge commission for:

* Cancelled sessions.
* No-shows.
* Expired queues.
* Incomplete services.
* Duplicate completion requests.
* Duplicate sales records.

A single completed customer session involving multiple services must not automatically generate multiple commissions unless the business model is explicitly changed.

29.1 Commission Records

Each commission record should include:

* Commission ID.
* Business ID.
* Branch ID.
* Completed service session ID.
* Commission amount.
* Commission rate applied.
* Commission date.
* Settlement status.
* Payment reference, where applicable.

29.2 Owner Commission Dashboard

Display:

* Today’s commission.
* Weekly commission.
* Monthly commission.
* Total commission incurred.
* Total commission paid.
* Outstanding commission.
* Commission history.
* Settlement history.

29.3 Platform Administration

UpNext administrators should be able to view:

* Commission by business.
* Commission by branch.
* Total platform commission.
* Outstanding balances.
* Paid balances.
* Settlement records.
* Authorised adjustments.

Maintain separate records for:

* Salon revenue.
* Commission expense.
* Commission payable.
* Commission payments.
* Outstanding commission.

Historical commission amounts must remain unchanged if the platform commission rate changes in the future.

⸻

30. SALON OWNER MAIN DASHBOARD

Provide consolidated or branch-specific information according to the selected filter.

Dashboard metrics should include:

* Total customers today.
* Remote customers.
* Walk-in customers.
* Customers waiting.
* Customers currently in service.
* Completed services.
* Cancelled services.
* No-shows.
* Active barbers.
* Daily revenue.
* Monthly revenue.
* Daily expenses.
* Monthly expenses.
* Estimated operating profit.
* Commission incurred.
* Outstanding commission.
* Branch performance.

Support appropriate data endpoints for:

* Interactive charts.
* Revenue trends.
* Expense trends.
* Customer trends.
* Service distribution.
* Branch comparison.
* Barber comparison.
* Remote versus walk-in customers.

The dashboard must use real records rather than hardcoded figures.

⸻

31. BARBER PERFORMANCE ANALYTICS

Create individual barber performance data based on recorded activity.

Metrics should include:

* Customers served.
* Completed sessions.
* Cancelled sessions.
* Average rating.
* Number of reviews.
* Average service duration.
* Returning customers.
* Popular services.
* Recorded service revenue, where authorised.
* Daily performance.
* Weekly performance.
* Monthly performance.
* Historical trends.

Preserve the relevant branch association for historical performance.

Calculate returning customers using a consistently defined customer identity and repeat-visit methodology.

Anonymous walk-in customers should not automatically be classified as identifiable returning customers.

Owners should be able to explore detailed barber performance.

Barbers should be able to access their own authorised performance information.

⸻

32. CUSTOMER MANAGEMENT AND ANALYTICS

Allow authorised salon owners to understand their customer activity.

Provide:

* Total customers.
* New customers.
* Returning customers.
* Repeat visit frequency.
* Last visit date.
* Popular services.
* Remote versus walk-in customers.
* Customer retention.
* Customer activity trends.
* Customers who have not returned within a defined period.

Clearly define metrics and reporting periods.

Respect customer privacy.

Salon owners must not gain unrestricted access to customer activity at unrelated businesses.

Do not expose unnecessary personal information.

⸻

33. CUSTOMER VISIT HISTORY

Registered customers should be able to view their own completed visits.

Each visit may include:

* Salon name.
* Branch name.
* Barber name.
* Visit date.
* Service completed.
* Selected hairstyle.
* Agreed final price.
* Actual payment recorded.
* Payment status.
* Review status.

Allow customers to:

* View previous hairstyles.
* Revisit a salon.
* Select a previous hairstyle.
* Leave an eligible review.

Prevent unauthorised access to another customer’s visit history.

⸻

34. CUSTOMER REVIEWS AND RATINGS

Customers should be able to leave reviews following genuine completed service sessions.

Support:

* Overall salon rating.
* Optional barber rating.
* Written review.
* Review creation date.
* Associated completed visit.
* Appropriate moderation status.

Implement:

* Duplicate review prevention.
* Verified visit association.
* Review editing where permitted.
* Review reporting.
* Moderation tools.
* Rating recalculation.

Prevent customers from reviewing services they did not receive.

Calculate salon and barber ratings using eligible reviews.

⸻

35. NOTIFICATION SYSTEM

Implement a notification system connecting the Customer App and Business App.

Customer Notifications

Notify customers when:

* Queue joining is confirmed.
* Arrival deadline is approaching.
* Arrival is verified.
* Queue position changes significantly.
* Their turn is approaching.
* Their barber is reassigned.
* Their service begins.
* Their service completes.
* Their queue expires.
* Their queue is cancelled.
* An appointment is accepted or rejected.

Business Notifications

Notify relevant authorised staff when:

* A remote customer joins.
* A customer arrives.
* A customer updates their selected hairstyle.
* An appointment request is received.
* A customer cancels.
* A customer is assigned or reassigned.
* Relevant operational changes occur.

Support appropriate notification channels:

* In-app notifications.
* Push notifications, where configured.
* SMS or email where required and supported.

Maintain notification history and delivery status where applicable.

Avoid sending sensitive customer information or verification codes through inappropriate public channels.

⸻

36. AI BUSINESS ASSISTANT

Develop an owner-focused AI Business Assistant connected to authorised business information.

Suggested questions:

* How much did I earn this month?
* Who served the most customers?
* What was my busiest day?
* Which service is most popular?
* How many customers haven’t returned?
* Compare this month with last month.
* Which branch is performing best?
* Which expenses have increased?
* What is my current estimated profit?
* How much commission do I owe?
* What are my peak operating hours?

The assistant should:

* Retrieve authorised business data.
* Respect branch and business permissions.
* Use actual transaction records.
* Provide relevant statistics.
* Support historical comparisons.
* Return chart-ready data where appropriate.
* Clearly communicate missing or insufficient information.

Financial calculations should be performed using reliable backend queries and calculation functions rather than relying on an AI model to invent or estimate financial figures.

If a language model provider is used:

* Keep API credentials server-side.
* Restrict data access.
* Apply rate limits.
* Monitor usage and costs.
* Protect customer privacy.
* Prevent unauthorised database operations.
* Avoid providing unrestricted database credentials or execution permissions.

The core business dashboard must remain functional independently of the AI assistant.

⸻

37. BUSINESS REPORTS AND EXPORTS

Provide appropriate reports for:

* Daily sales.
* Weekly sales.
* Monthly sales.
* Expense summaries.
* Profit summaries.
* Commission records.
* Barber performance.
* Customer activity.
* Branch comparisons.
* Payment collections.
* Outstanding customer amounts.

Where supported by the existing frontend, allow authorised users to export reports in appropriate formats such as CSV or PDF.

Reports must respect:

* Business ownership.
* Branch permissions.
* User role permissions.
* Selected date ranges.
* Currency settings.

⸻

38. DATABASE ARCHITECTURE

Design an appropriate relational database structure or equivalent reliable persistent data architecture.

Recommended entities include:

* Users.
* User Profiles.
* Customer Profiles.
* Authentication Identities.
* Roles.
* Permissions.
* Businesses.
* Business Owners.
* Branches.
* Branch Operating Hours.
* Staff.
* Staff Branch Assignments.
* Barbers.
* Barber Availability.
* Services.
* Branch Services.
* Service Price History.
* Queue Entries.
* Queue Token Sequences.
* Arrival Verification Codes.
* Queue Status History.
* Queue Assignments.
* Appointments.
* Active Service Sessions.
* Completed Service Sessions.
* Session Service Items.
* Agreed Price History.
* Payments.
* Sales Transactions.
* Financial Adjustments.
* Expense Categories.
* Expenses.
* Expense Attachments.
* Assets.
* Liabilities.
* Liability Payments.
* Commission Records.
* Commission Settlements.
* Hairstyle Categories.
* Hairstyles.
* Hairstyle Images.
* Customer Favourites.
* Queue Hairstyle Selections.
* AI Hairstyle Requests.
* Reviews.
* Notifications.
* Business Settings.
* Branch Settings.
* Audit Logs.

The final database design may consolidate or extend these entities depending on the existing architecture.

Implement:

* Appropriate primary keys.
* Foreign keys.
* Unique constraints.
* Data validation.
* Referential integrity.
* Database indexes.
* Transaction integrity.
* Migration scripts.
* Creation and update timestamps.
* Business and branch ownership relationships.

Use appropriate fixed-precision numeric types for monetary values.

Do not use floating-point calculations for financial transaction amounts.

⸻

39. API DEVELOPMENT

Develop secure, documented API endpoints supporting the existing frontend.

Required API groups include:

* Authentication APIs.
* Customer Profile APIs.
* Business Registration APIs.
* Salon Discovery APIs.
* Branch Management APIs.
* Staff Management APIs.
* Barber Availability APIs.
* Service Management APIs.
* Pricing APIs.
* Queue Management APIs.
* Arrival Verification APIs.
* Appointment APIs.
* QR Code APIs.
* Hairstyle Catalogue APIs.
* Customer Favourites APIs.
* AI Hairstyle APIs.
* Service Session APIs.
* Sales APIs.
* Payment APIs.
* Expense APIs.
* Asset and Liability APIs.
* Commission APIs.
* Financial Analytics APIs.
* Barber Performance APIs.
* Customer Analytics APIs.
* Customer History APIs.
* Review APIs.
* Notification APIs.
* AI Business Assistant APIs.
* Platform Administration APIs.

Each endpoint should implement appropriate:

* Authentication.
* Authorisation.
* Input validation.
* Data isolation.
* Error handling.
* Rate limiting.
* Pagination.
* Filtering.
* Sorting.
* Consistent response structures.
* Relevant audit logging.

Document the API contracts so the existing frontend can be integrated reliably.

⸻

40. REAL-TIME DATA SYNCHRONISATION

The platform must support real-time or appropriately near-real-time updates.

Examples:

* Customer joins queue → Assigned barber receives the customer.
* Barber verifies arrival → Customer countdown stops.
* Customer selects a different hairstyle → Barber receives updated reference.
* Barber starts service → Customer sees In Service status.
* Barber completes service → Owner’s revenue and commission records update.
* Owner adds expense → Financial dashboard updates.
* Barber takes break → Customer availability information updates.

Use appropriate WebSockets, server-sent events, database subscriptions or other suitable mechanisms supported by the existing technology.

Ensure that clients only receive real-time events they are authorised to access.

⸻

41. SECURITY REQUIREMENTS

Implement production-appropriate security controls.

Requirements include:

* Secure authentication.
* Secure password hashing.
* Secure session management.
* Verified account recovery.
* Role-based authorisation.
* Business-level data isolation.
* Branch-level data isolation.
* Customer-level data isolation.
* Input validation.
* API rate limiting.
* Secure arrival verification.
* Secure file uploads.
* Protection against unauthorised record modification.
* Protection against common web application vulnerabilities.
* Secure storage of API credentials.
* HTTPS encryption.
* Audit logging.
* Database access restrictions.
* Appropriate backup procedures.
* Appropriate customer data retention and deletion controls.

Never expose private credentials, secret API keys or privileged database access in frontend code.

Test specifically that:

* One owner cannot access another salon’s records.
* A barber cannot access unauthorised financial records.
* A manager cannot access an unauthorised branch.
* A customer cannot access another customer’s private records.
* Public queue tokens cannot be used to retrieve private information.
* Arrival codes cannot be reused.
* Duplicate service completion cannot create duplicate revenue or commissions.

⸻

42. BUSINESS LOGIC AND DATA INTEGRITY

The backend must be the authoritative source of business data.

Do not rely solely on frontend calculations or frontend state.

Implement server-side validation for:

* Queue eligibility.
* Branch availability.
* Barber availability.
* Valid service selection.
* Arrival deadline.
* Verification code validity.
* Queue status transitions.
* Service commencement.
* Final-price confirmation.
* Service completion.
* Sales recording.
* Expense recording.
* Commission calculations.
* Appointment conflicts.
* Permission enforcement.

Financially significant operations must use appropriate transaction handling.

Prevent duplicate processing caused by:

* Double-clicking buttons.
* Repeated API requests.
* Network retries.
* Concurrent staff operations.
* Application reconnection.

Preserve audit trails for significant business and financial changes.

⸻

43. LOCALISATION AND REGIONAL CONFIGURATION

The initial operating market is Sri Lanka.

Default settings:

* Currency: LKR.
* Time zone: Asia/Colombo.
* Appropriate Sri Lankan telephone number handling.
* Local date and time formatting.
* Configurable branch operating hours.

Structure the application to support future localisation, including:

* English.
* Tamil.
* Sinhala.

Store timestamps consistently and convert them appropriately for user-facing displays and business reporting.

Support future geographic expansion without unnecessarily rebuilding the database.

⸻

44. PERFORMANCE AND SCALABILITY

Design the backend to support increasing numbers of:

* Registered salons.
* Businesses with multiple branches.
* Customers.
* Barbers.
* Simultaneous queue requests.
* Transactions.
* Hairstyle photographs.
* Notifications.

Implement appropriate:

* Database indexes.
* Efficient queries.
* Pagination.
* Image optimisation.
* Caching where suitable.
* Background processing for appropriate server-side workloads.
* Connection management.
* Error monitoring.
* Application logging.
* Backup and recovery processes.

Avoid unnecessarily complex infrastructure during the initial launch while maintaining a clear path for future scalability.

⸻

45. FRONTEND INTEGRATION AND DESIGN PRESERVATION

Preserve the existing UpNext frontend design and functionality.

Brand colours:

* Primary teal: #069494
* Dark teal: #047575
* Light teal: #DDF3F1
* Steel grey: #607D8B
* Light steel: #CFD8DC
* Background: #F7FAFA
* White: #FFFFFF
* Main text: #24343A
* Secondary text: #718096

The backend must support the existing:

* Navigation.
* Dashboards.
* Interactive cards.
* Charts.
* Queue screens.
* Forms.
* Image galleries.
* Notifications.
* Loading states.
* Responsive mobile layouts.
* Customer and business workflows.

Do not unnecessarily change the visual design.

Replace hardcoded values and temporary local functionality with genuine backend integrations wherever applicable.

Ensure proper handling of:

* Loading.
* Empty states.
* Failed requests.
* Connection interruptions.
* Validation errors.
* Expired sessions.
* Permission errors.
* Successful operations.

⸻

46. PLATFORM ADMINISTRATION AND OPERATIONS

Provide appropriate administrative tools for operating UpNext as a business.

Platform administrators should be able to manage:

* Registered businesses.
* Active salon branches.
* Pending registrations.
* Suspended businesses.
* Registered customers.
* Staff accounts.
* Platform usage.
* Completed service sessions.
* Commission income.
* Outstanding commissions.
* Commission settlements.
* Reported reviews.
* Customer complaints.
* Hairstyle catalogue assets.
* Platform configuration.

Provide platform-level statistics such as:

* Total registered businesses.
* Active businesses.
* Total branches.
* Active barbers.
* Total customers.
* Total completed sessions.
* Remote versus walk-in sessions.
* Total commission incurred.
* Total commission received.
* Outstanding commission.
* Business growth trends.

Platform administrators must only access personal or confidential data where required for legitimate authorised operational purposes.

⸻

47. TESTING AND QUALITY ASSURANCE

Before public launch, thoroughly test the complete system.

Authentication

* Customer registration.
* Owner registration.
* Staff account creation.
* Login.
* Logout.
* Password recovery.
* Session expiry.
* Role-based permissions.

Business Registration

* Business creation.
* Branch creation.
* Salon approval.
* Branch activation.
* Service configuration.
* Staff assignment.

Queue Management

* Sequential UN token generation.
* Secure six-digit code generation.
* Verification code uniqueness.
* Valid arrival verification.
* Invalid code handling.
* Expired code handling.
* Replay prevention.
* Walk-in registration.
* Remote queue joining.
* Arrival countdown accuracy.
* Barber assignment.
* Customer reassignment.
* Queue cancellation.
* Queue expiration.
* Queue progression.
* Concurrent queue requests.

Hairstyle Catalogue

* All supplied categories imported.
* Correct hairstyle names.
* Correct primary images.
* Available image angles.
* Favourite hairstyles.
* Customer selection.
* Barber reference viewing.
* Hairstyle updates.
* Historical hairstyle retention.

Service Management

* Arrival requirement.
* Agreed final-price recording.
* Final-price updates.
* Start service.
* Current service persistence.
* Complete service.
* Service cancellation.
* Duplicate completion prevention.

Financial Management

* Revenue recording.
* Actual collections.
* Outstanding amounts.
* Expense recording.
* Custom expense categories.
* Manual sales.
* Financial adjustments.
* Asset records.
* Liability records.
* Profit calculations.
* Branch-wise financial reporting.

Commission

* LKR 30 per eligible completed session.
* Remote customer commission.
* Walk-in customer commission.
* Appointment commission.
* No commission for cancelled sessions.
* No commission for no-shows.
* Duplicate prevention.
* Commission settlements.
* Outstanding balances.
* No double counting in profit calculations.

Multiple Branches

* Independent queues.
* Independent services.
* Independent prices.
* Independent sales.
* Independent expenses.
* Branch-specific permissions.
* Staff transfers.
* Consolidated reporting.

Security

* Cross-business access attempts.
* Unauthorised branch access.
* Unauthorised financial access.
* Private customer information protection.
* Verification code guessing protection.
* Invalid session handling.
* Malicious input handling.
* File upload validation.

Reliability

* Page refresh.
* Application reopening.
* Network interruption.
* Duplicate requests.
* Concurrent staff actions.
* Real-time reconnection.
* Database transaction recovery.

⸻

48. COMPLETE END-TO-END WORKFLOWS

The following journeys must operate successfully across both applications.

Journey 1: Remote Customer

Customer opens UpNext → Searches salons → Selects branch → Selects service → Selects barber or Any Available Barber → Selects hairstyle → Joins queue → Receives public UN token → Receives private six-digit code → Tracks arrival countdown → Reaches salon → Staff verifies code → Customer becomes Arrived → Barber confirms final price → Barber starts service → Barber completes service → Payment recorded → Customer history updated → Customer leaves review.

Journey 2: Walk-In Customer

Customer enters salon → Barber or receptionist adds walk-in → Name entered or anonymous customer created → Service selected → Barber assigned → Public token generated → Customer added to branch queue → Final price agreed → Service started → Service completed → Sales recorded → Commission recorded → Owner dashboard updated.

Journey 3: Salon Owner Registration

Owner registers → Creates business → Adds branch → Configures salon profile → Adds services → Configures starting prices → Adds staff → Assigns roles → Configures opening hours → Obtains required approval → Activates branch → Begins receiving customers.

Journey 4: Business Financial Management

Service completed → Revenue recorded → Payment recorded → Commission recorded → Owner adds expense → Expense records updated → Profit recalculated → Financial dashboard updated → Reports available.

Journey 5: Multiple Branch Management

Owner adds multiple branches → Assigns staff → Configures independent services and pricing → Operates independent branch queues → Records branch-specific transactions → Switches between branches → Views consolidated business performance.

⸻

49. DEVELOPMENT AND IMPLEMENTATION APPROACH

Implement changes incrementally.

Recommended development sequence:

Phase 1: Architecture and Foundation

* Existing project inspection.
* Database architecture.
* API architecture.
* Authentication.
* Role-based access.
* Business and branch isolation.

Phase 2: Salon Operations

* Business registration.
* Branch registration.
* Staff management.
* Service management.
* Barber availability.
* Salon discovery.

Phase 3: Queue Management

* Remote queues.
* Walk-in queues.
* Public UN tokens.
* Secret six-digit codes.
* Arrival verification.
* Arrival countdown.
* Queue assignments.
* Real-time synchronisation.

Phase 4: Hairstyle Integration

* Catalogue import.
* Image storage.
* Hairstyle categories.
* Favourites.
* Customer hairstyle selection.
* Barber reference integration.

Phase 5: Service and Financial Transactions

* Agreed final prices.
* Currently in Service.
* Service completion.
* Payments.
* Sales.
* Expenses.
* Commission.
* Assets and liabilities.

Phase 6: Analytics and Additional Features

* Owner analytics.
* Barber performance.
* Customer analytics.
* Customer history.
* Reviews.
* Notifications.
* Appointments.
* QR codes.
* Business reports.

Phase 7: AI Integrations

* AI Business Assistant.
* AI Hairstyle Studio.
* Provider configuration.
* Cost controls.
* Privacy protections.

Phase 8: Administration and Launch Preparation

* Platform administration.
* Security testing.
* Integration testing.
* Performance testing.
* Production deployment configuration.
* Backup and recovery.
* Documentation.

After each phase, verify that previously functioning workflows remain operational.

⸻

50. FINAL DEVELOPER DELIVERABLES

Provide:

1. Complete backend source code.
2. Database schema and relationship documentation.
3. Database migration scripts.
4. API documentation.
5. Authentication implementation.
6. Role and permission matrix.
7. Customer App integration.
8. Business App integration.
9. Platform administration functionality.
10. Queue management implementation.
11. Financial management implementation.
12. Hairstyle catalogue integration.
13. Real-time communication implementation.
14. Environment variable configuration documentation.
15. Deployment instructions.
16. Backup and recovery instructions.
17. Automated and manual testing results.
18. Known limitations.
19. Outstanding integration requirements.
20. Production launch checklist.

Clearly identify any functionality requiring:

* Third-party API subscriptions.
* External authentication configuration.
* SMS or email providers.
* Push notification services.
* AI providers.
* Cloud storage.
* Hosting infrastructure.
* Payment integrations, if subsequently required.

Do not introduce unnecessary paid dependencies without approval.

Do not declare the application production-ready until the essential functionality, security controls and end-to-end integration have been implemented and verified.

⸻

FINAL OBJECTIVE

Build UpNext into a fully integrated salon technology ecosystem consisting of two separate applications operating through one secure and reliable backend.

The Customer App must make it effortless for customers to discover salons, choose hairstyles, select services, join queues and track their turns.

The Business App must make it practical for barbers to manage customers, for receptionists to coordinate queues, for managers to operate branches and for owners to manage their complete businesses.

The backend must ensure accurate queue management, secure arrival verification, correct pricing, reliable financial records, transparent commission accounting and appropriate data isolation.

Preserve the established UpNext frontend, functionality and visual identity while connecting every required feature to genuine backend services.

UpNext — Convenience Redefined.